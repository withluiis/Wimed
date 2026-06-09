package com.example.db

import android.util.Log
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class BoxRepository(
    private val boxDao: BoxDao,
    private val userDao: UserDao
) {
    val allBoxes: Flow<List<SurgicalBox>> = boxDao.getAllBoxes()
    val recentLogs: Flow<List<MovementLog>> = boxDao.getRecentLogs()

    suspend fun getBoxById(id: String): SurgicalBox? = boxDao.getBoxById(id)
    
    fun getBoxFlowById(id: String): Flow<SurgicalBox?> = boxDao.getBoxFlowById(id)

    suspend fun insertBox(box: SurgicalBox) {
        boxDao.insertBox(box)
    }

    suspend fun addNewBox(box: SurgicalBox) {
        boxDao.insertBox(box)
        try {
            val response = SupabaseClient.service.upsertSurgicalBoxes(listOf(box))
            if (response.isSuccessful) {
                Log.i("BoxRepository", "Successfully inserted new box ${box.id} on Supabase")
            } else {
                Log.e("BoxRepository", "Failed to insert new box on Supabase: ${response.code()}")
            }
        } catch (e: Exception) {
            Log.e("BoxRepository", "Failed to sync new box to Supabase: ${e.message}")
        }
    }

    suspend fun syncAllWithSupabase() {
        try {
            // 1. Sync users
            val remoteUsers = SupabaseClient.service.getUsers()
            if (remoteUsers.isNotEmpty()) {
                for (user in remoteUsers) {
                    userDao.insertUser(user)
                }
                Log.i("BoxRepository", "Successfully synced ${remoteUsers.size} users from Supabase")
            } else {
                val localUsers = userDao.getAllUsersFlow().first()
                for (user in localUsers) {
                    SupabaseClient.service.upsertUser(user)
                }
                Log.i("BoxRepository", "Seeded ${localUsers.size} local users to empty Supabase storage")
            }
        } catch (e: Exception) {
            Log.e("BoxRepository", "Sync users from Supabase failed: ${e.message}")
        }

        try {
            // 2. Sync boxes
            val remoteBoxes = SupabaseClient.service.getSurgicalBoxes()
            if (remoteBoxes.isNotEmpty()) {
                boxDao.insertBoxes(remoteBoxes)
                Log.i("BoxRepository", "Successfully synced ${remoteBoxes.size} boxes from Supabase")
            } else {
                val localBoxes = boxDao.getAllBoxes().first()
                if (localBoxes.isNotEmpty()) {
                    SupabaseClient.service.upsertSurgicalBoxes(localBoxes)
                    Log.i("BoxRepository", "Seeded ${localBoxes.size} local boxes to empty Supabase storage")
                }
            }
        } catch (e: Exception) {
            Log.e("BoxRepository", "Sync boxes from Supabase failed: ${e.message}")
        }

        try {
            // 3. Sync logs
            val remoteLogs = SupabaseClient.service.getMovementLogs()
            if (remoteLogs.isNotEmpty()) {
                for (log in remoteLogs) {
                    boxDao.insertLog(log)
                }
                Log.i("BoxRepository", "Successfully synced ${remoteLogs.size} logs from Supabase")
            } else {
                val localLogs = boxDao.getRecentLogs().first()
                for (log in localLogs) {
                    SupabaseClient.service.insertMovementLog(
                        MovementLogRequest(
                            boxId = log.boxId,
                            boxName = log.boxName,
                            fromLocation = log.fromLocation,
                            toLocation = log.toLocation,
                            timestamp = log.timestamp,
                            operatorName = log.operatorName,
                            isUrgentReprocess = log.isUrgentReprocess
                        )
                    )
                }
                Log.i("BoxRepository", "Seeded ${localLogs.size} local logs to empty Supabase storage")
            }
        } catch (e: Exception) {
            Log.e("BoxRepository", "Sync logs from Supabase failed: ${e.message}")
        }
    }

    suspend fun updateLocation(boxId: String, newLocation: String, isUrgent: Boolean, operator: String = "luisaliaga2e@gmail.com") {
        val existing = boxDao.getBoxById(boxId) ?: return
        
        // Log movement
        val log = MovementLog(
            boxId = boxId,
            boxName = existing.name,
            fromLocation = existing.currentLocation,
            toLocation = newLocation,
            isUrgentReprocess = isUrgent,
            operatorName = operator
        )
        boxDao.insertLog(log)

        // Urgency resolution check:
        // - Move to "Recepción de material": set user chosen urgency
        // - Move to "Central estéril", "Bodega estéril" or any "Pabellón": successfully completed sterilisation/usage cycle, so clear urgency
        // - Move elsewhere (e.g. washing, assembly, process): carry over the previous box urgency state
        val resolvedUrgent = if (newLocation == "Central estéril" || newLocation == "Bodega estéril" || newLocation.startsWith("Pabellón")) {
            false
        } else {
            if (newLocation == "Recepción de material") isUrgent else existing.isUrgentReprocess ?: false
        }

        val updatedStatus = when {
            newLocation == "Recepción de material" && resolvedUrgent -> "revision"
            newLocation == "Recepción de material" -> "revision"
            newLocation == "Área lavado" -> "lavado"
            newLocation == "Área armado" -> "armado"
            newLocation == "En proceso" -> "en_proceso"
            newLocation == "Central estéril" || newLocation == "Bodega estéril" -> "esteril"
            newLocation.startsWith("Pabellón") -> "en_uso"
            newLocation == "Detenida/Fuera de servicio" -> "fuera_servicio"
            else -> existing.status
        }

        val sdf = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.getDefault())
        val nowStr = sdf.format(Date())
        // Sterilized expires in 30 days
        val expireStr = if (updatedStatus == "esteril") {
            val thirtyDaysMs = 1000L * 60 * 60 * 24 * 30
            sdf.format(Date(System.currentTimeMillis() + thirtyDaysMs))
        } else {
            existing.expiresAt
        }

        val updated = existing.copy(
            currentLocation = newLocation,
            status = updatedStatus,
            isUrgentReprocess = resolvedUrgent,
            isOperational = if (newLocation == "Detenida/Fuera de servicio") false else true,
            sterilizedAt = if (updatedStatus == "esteril") nowStr else existing.sterilizedAt,
            expiresAt = if (updatedStatus == "esteril") expireStr else existing.expiresAt,
            urgencySelectedAt = if (newLocation == "Recepción de material" && resolvedUrgent) System.currentTimeMillis() else existing.urgencySelectedAt,
            lastUpdatedBy = operator
        )
        boxDao.updateBox(updated)

        // Asynchronously/Background attempt to push to Supabase REST API
        try {
            val patchMap = mapOf<String, Any>(
                "current_location" to updated.currentLocation,
                "status" to updated.status,
                "is_urgent_reprocess" to (updated.isUrgentReprocess ?: false),
                "is_operational" to (updated.isOperational ?: true),
                "sterilized_at" to (updated.sterilizedAt ?: ""),
                "expires_at" to (updated.expiresAt ?: ""),
                "last_updated_by" to (updated.lastUpdatedBy ?: ""),
                "urgency_selected_at" to (updated.urgencySelectedAt ?: 0L)
            )
            val boxResp = SupabaseClient.service.patchSurgicalBox("eq.$boxId", patchMap)
            if (!boxResp.isSuccessful) {
                Log.e("BoxRepository", "Failed to patch box $boxId status/location on Supabase: ${boxResp.code()} - ${boxResp.errorBody()?.string()}")
            }
            
            val logRequest = MovementLogRequest(
                boxId = log.boxId,
                boxName = log.boxName,
                fromLocation = log.fromLocation,
                toLocation = log.toLocation,
                timestamp = log.timestamp,
                operatorName = log.operatorName,
                isUrgentReprocess = log.isUrgentReprocess
            )
            val logResp = SupabaseClient.service.insertMovementLog(logRequest)
            if (!logResp.isSuccessful) {
                Log.e("BoxRepository", "Failed to insert log on Supabase: ${logResp.code()} - ${logResp.errorBody()?.string()}")
            }
            Log.i("BoxRepository", "Successfully synced update for box $boxId to Supabase Rest API")
        } catch (e: Exception) {
            Log.e("BoxRepository", "Failed to sync box $boxId updates to Supabase: ${e.message}")
        }
    }

    suspend fun seedMockDatabaseIfEmpty() {
        val list = listOf(
            SurgicalBox("WIM-C001", "CIRUGÍA N°1", "Cirugía", "RED_SALUD_TEMUCO", "esteril", "Bodega estéril", 40, 40, "COMPLETA", true, "2026-05-25 12:00:00+00", "2026-06-24 12:00:00+00"),
            SurgicalBox("WIM-C002", "CIRUGÍA N°2", "Cirugía", "RED_SALUD_TEMUCO", "revision", "Área armado", 40, 38, "INCOMPLETA", false),
            SurgicalBox("WIM-C003", "CIRUGÍA N°3", "Cirugía", "RED_SALUD_TEMUCO", "esteril", "Central estéril", 40, 40, "COMPLETA", true, "2026-05-25 12:00:00+00", "2026-06-24 12:00:00+00"),
            SurgicalBox("WIM-C004", "CIRUGÍA N°4", "Cirugía", "RED_SALUD_TEMUCO", "en_uso", "Pabellón 1", 40, 40, "COMPLETA", true, "2026-05-25 12:00:00+00", "2026-06-24 12:00:00+00"),
            SurgicalBox("WIM-C005", "CIRUGÍA N°5", "Cirugía", "RED_SALUD_TEMUCO", "esteril", "Central estéril", 40, 40, "COMPLETA", true, "2026-05-25 12:00:00+00", "2026-06-24 12:00:00+00"),
            SurgicalBox("WIM-C012", "BANDEJA LAPAROSCOPIA N° 1", "Cirugía", "RED_SALUD_TEMUCO", "en_proceso", "En proceso", 40, 40, "COMPLETA", true, "2026-05-25 12:00:00+00", "2026-06-24 12:00:00+00"),
            SurgicalBox("WIM-C013", "BANDEJA LAPAROSCOPIA N° 2", "Cirugía", "RED_SALUD_TEMUCO", "en_proceso", "En proceso", 40, 40, "COMPLETA", true, "2026-05-25 12:00:00+00", "2026-06-24 12:00:00+00"),
            SurgicalBox("WIM-C024", "CAJA BARIÁTRICA N° 1", "Cirugía", "RED_SALUD_TEMUCO", "esteril", "Bodega estéril", 40, 40, "COMPLETA", true),
            SurgicalBox("WIM-C047", "CAJA PEDIÁTRICA N°1", "Cirugía", "RED_SALUD_TEMUCO", "revision", "Área lavado", 30, 29, "INCOMPLETA", false),
            
            SurgicalBox("WIM-G001", "GINECOLOGÍA ABIERTA N°1", "Ginecología", "RED_SALUD_TEMUCO", "esteril", "Bodega estéril", 40, 40, "COMPLETA", true, "2026-05-25 12:00:00+00", "2026-06-24 12:00:00+00"),
            SurgicalBox("WIM-G002", "GINECOLOGÍA ABIERTA N°2", "Ginecología", "RED_SALUD_TEMUCO", "esteril", "Bodega estéril", 40, 40, "COMPLETA", true, "2026-05-25 12:00:00+00", "2026-06-24 12:00:00+00"),
            SurgicalBox("WIM-G006", "BANDEJA HISTEROSCOPIA", "Ginecología", "RED_SALUD_TEMUCO", "en_uso", "Pabellón 3", 40, 40, "COMPLETA", true),
            SurgicalBox("WIM-G015", "CAJA LEGRADO N°1", "Ginecología", "RED_SALUD_TEMUCO", "revision", "Recepción de material", 40, 40, "COMPLETA", true),
            
            SurgicalBox("WIM-M001", "CAJA MAXILOFACIAL DR ZURBUCHEN", "Maxilofacial", "RED_SALUD_TEMUCO", "esteril", "Bodega estéril", 40, 40, "COMPLETA", true),
            
            SurgicalBox("WIM-O001", "CAJA CORNEAL", "Oftalmología", "RED_SALUD_TEMUCO", "en_uso", "Pabellón 5", 25, 25, "COMPLETA", true),
            SurgicalBox("WIM-O004", "CAJA CATARATA N°1", "Oftalmología", "RED_SALUD_TEMUCO", "esteril", "Central estéril", 40, 40, "COMPLETA", true),
            
            SurgicalBox("WIM-R001", "AMÍGDALAS N°1", "Otorrinolaringología", "RED_SALUD_TEMUCO", "en_uso", "Pabellón 8", 25, 25, "COMPLETA", true),
            SurgicalBox("WIM-R009", "RINOPLASTIA", "Otorrinolaringología", "RED_SALUD_TEMUCO", "revision", "Recepción de material", 45, 45, "COMPLETA", true, null, null, null, true, System.currentTimeMillis()),
            SurgicalBox("WIM-R013", "CAJA FISURA PALATINA", "Otorrinolaringología", "RED_SALUD_TEMUCO", "esteril", "Bodega estéril", 40, 40, "COMPLETA", true),
            
            SurgicalBox("WIM-T001", "ARTROSCOPIA PROMEDON N°1", "Traumatología", "RED_SALUD_TEMUCO", "esteril", "Central estéril", 40, 40, "COMPLETA", true),
            SurgicalBox("WIM-T020", "CAJA DE CADERA N°1", "Traumatología", "RED_SALUD_TEMUCO", "en_uso", "Pabellón 2", 40, 40, "COMPLETA", true),
            SurgicalBox("WIM-T031", "MOTOR GF SYSTEM 8", "Traumatología", "RED_SALUD_TEMUCO", "revision", "Recepción de material", 20, 20, "COMPLETA", true, null, null, null, true, System.currentTimeMillis() - 500000),
            SurgicalBox("WIM-T040", "ASEO QUIRÚRGICO", "Traumatología", "RED_SALUD_TEMUCO", "esteril", "Bodega estéril", 40, 40, "COMPLETA", true),
            
            SurgicalBox("WIM-E001", "CAJA PRÓSTATA NUEVA", "Urología", "RED_SALUD_TEMUCO", "esteril", "Bodega estéril", 40, 40, "COMPLETA", true),
            SurgicalBox("WIM-E012", "URETEROSCOPIO FLEXIBLE HAWK N°1", "Urología", "RED_SALUD_TEMUCO", "esteril", "Central estéril", 30, 30, "COMPLETA", true),
            
            SurgicalBox("WIM-V001", "CAJA VASCULAR", "Vascular", "RED_SALUD_TEMUCO", "esteril", "Bodega estéril", 40, 40, "COMPLETA", true),
            
            SurgicalBox("WIM-OPT001", "ÓPTICA 30-4 DR RODRIGUEZ", "Ópticas", "RED_SALUD_TEMUCO", "esteril", "Bodega estéril", 1, 1, "COMPLETA", true)
        )
        boxDao.insertBoxes(list)
        
        // Log preseeded entries
        boxDao.insertLog(MovementLog(boxId = "WIM-R009", boxName = "RINOPLASTIA", fromLocation = "Central estéril", toLocation = "Recepción de material", isUrgentReprocess = true))
        boxDao.insertLog(MovementLog(boxId = "WIM-T031", boxName = "MOTOR GF SYSTEM 8", fromLocation = "Central estéril", toLocation = "Recepción de material", isUrgentReprocess = true))
        boxDao.insertLog(MovementLog(boxId = "WIM-C004", boxName = "CIRUGÍA N°4", fromLocation = "Bodega estéril", toLocation = "Pabellón 1"))
    }
}
