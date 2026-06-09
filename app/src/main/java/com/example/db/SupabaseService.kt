package com.example.db

import retrofit2.Response
import retrofit2.http.*

interface SupabaseService {
    @GET("user_accounts")
    suspend fun getUsers(): List<UserAccount>

    @GET("user_accounts")
    suspend fun getUserByEmail(
        @Query("email") emailFilter: String // e.g. "eq.luisaliaga2e@gmail.com"
    ): List<UserAccount>

    @POST("user_accounts")
    @Headers("Prefer: resolution=merge-duplicates")
    suspend fun upsertUser(@Body user: UserAccount): Response<Unit>

    @PATCH("user_accounts")
    suspend fun patchUser(
        @Query("email") emailFilter: String, // e.g. "eq.luisaliaga2e@gmail.com"
        @Body updates: Map<String, @JvmSuppressWildcards Any>
    ): Response<Unit>

    @GET("surgical_boxes")
    suspend fun getSurgicalBoxes(): List<SurgicalBox>

    @POST("surgical_boxes")
    @Headers("Prefer: resolution=merge-duplicates")
    suspend fun upsertSurgicalBoxes(@Body boxes: List<SurgicalBox>): Response<Unit>

    @PATCH("surgical_boxes")
    suspend fun patchSurgicalBox(
        @Query("id") idFilter: String, // e.g. "eq.WIM-C001"
        @Body updates: Map<String, @JvmSuppressWildcards Any>
    ): Response<Unit>

    @GET("movement_logs")
    suspend fun getMovementLogs(): List<MovementLog>

    @POST("movement_logs")
    @Headers("Prefer: resolution=merge-duplicates")
    suspend fun insertMovementLog(@Body log: MovementLogRequest): Response<Unit>
}
