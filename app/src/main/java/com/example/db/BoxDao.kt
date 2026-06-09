package com.example.db

import androidx.room.*
import kotlinx.coroutines.flow.Flow

@Dao
interface BoxDao {
    @Query("SELECT * FROM surgical_boxes ORDER BY name ASC")
    fun getAllBoxes(): Flow<List<SurgicalBox>>

    @Query("SELECT * FROM surgical_boxes WHERE id = :id LIMIT 1")
    suspend fun getBoxById(id: String): SurgicalBox?

    @Query("SELECT * FROM surgical_boxes WHERE id = :id LIMIT 1")
    fun getBoxFlowById(id: String): Flow<SurgicalBox?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertBoxes(boxes: List<SurgicalBox>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertBox(box: SurgicalBox)

    @Update
    suspend fun updateBox(box: SurgicalBox)

    @Query("SELECT * FROM movement_logs ORDER BY timestamp DESC LIMIT 100")
    fun getRecentLogs(): Flow<List<MovementLog>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertLog(log: MovementLog)

    @Query("DELETE FROM surgical_boxes")
    suspend fun clearAll()
}
