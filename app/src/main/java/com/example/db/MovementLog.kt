package com.example.db

import androidx.room.Entity
import androidx.room.PrimaryKey
import com.squareup.moshi.Json
import com.squareup.moshi.JsonClass

@Entity(tableName = "movement_logs")
@JsonClass(generateAdapter = true)
data class MovementLog(
    @PrimaryKey(autoGenerate = true) @Json(name = "log_id") val logId: Int = 0,
    @Json(name = "box_id") val boxId: String,
    @Json(name = "box_name") val boxName: String,
    @Json(name = "from_location") val fromLocation: String,
    @Json(name = "to_location") val toLocation: String,
    @Json(name = "timestamp") val timestamp: Long = System.currentTimeMillis(),
    @Json(name = "operator_name") val operatorName: String = "luisaliaga2e@gmail.com",
    @Json(name = "is_urgent_reprocess") val isUrgentReprocess: Boolean? = false
)

@JsonClass(generateAdapter = true)
data class MovementLogRequest(
    @Json(name = "box_id") val boxId: String,
    @Json(name = "box_name") val boxName: String,
    @Json(name = "from_location") val fromLocation: String,
    @Json(name = "to_location") val toLocation: String,
    @Json(name = "timestamp") val timestamp: Long = System.currentTimeMillis(),
    @Json(name = "operator_name") val operatorName: String = "luisaliaga2e@gmail.com",
    @Json(name = "is_urgent_reprocess") val isUrgentReprocess: Boolean? = false
)
