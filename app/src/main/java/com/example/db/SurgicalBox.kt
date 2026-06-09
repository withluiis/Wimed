package com.example.db

import androidx.room.Entity
import androidx.room.PrimaryKey
import com.squareup.moshi.Json
import com.squareup.moshi.JsonClass

@Entity(tableName = "surgical_boxes")
@JsonClass(generateAdapter = true)
data class SurgicalBox(
    @PrimaryKey @Json(name = "id") val id: String,
    @Json(name = "name") val name: String,
    @Json(name = "specialty") val specialty: String,
    @Json(name = "center_id") val centerId: String,
    @Json(name = "status") val status: String, // "esteril", "revision", "sucio", "en_proceso", "reproceso_urgente", etc.
    @Json(name = "current_location") val currentLocation: String, // "Pabellón 1".."Pabellón 8", "Recepción de material", "Área lavado", "Área armado", "En proceso", "Central estéril", "Bodega estéril"
    @Json(name = "pieces_expected") val piecesExpected: Int? = 0,
    @Json(name = "pieces_actual") val piecesActual: Int? = 0,
    @Json(name = "box_status") val boxStatus: String? = "COMPLETA",
    @Json(name = "is_operational") val isOperational: Boolean? = true,
    @Json(name = "sterilized_at") val sterilizedAt: String? = null,
    @Json(name = "expires_at") val expiresAt: String? = null,
    @Json(name = "last_updated_by") val lastUpdatedBy: String? = null,
    @Json(name = "is_urgent_reprocess") val isUrgentReprocess: Boolean? = false,
    @Json(name = "urgency_selected_at") val urgencySelectedAt: Long? = null
)
