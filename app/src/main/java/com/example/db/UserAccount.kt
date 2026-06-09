package com.example.db

import androidx.room.Entity
import androidx.room.PrimaryKey
import com.squareup.moshi.Json
import com.squareup.moshi.JsonClass

@Entity(tableName = "user_accounts")
@JsonClass(generateAdapter = true)
data class UserAccount(
    @PrimaryKey @Json(name = "email") val email: String,
    @Json(name = "name") val name: String,
    @Json(name = "role") val role: String,
    @Json(name = "status") val status: String, // "PENDIENTE", "APROBADO"
    @Json(name = "password_hash") val passwordHash: String,
    @Json(name = "created_at") val createdAt: Long? = System.currentTimeMillis()
)
