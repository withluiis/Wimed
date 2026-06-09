package com.example.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.db.AppDatabase
import com.example.db.BoxRepository
import com.example.db.SurgicalBox
import com.example.db.MovementLog
import com.example.db.UserAccount
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch

class BoxViewModel(application: Application) : AndroidViewModel(application) {
    private val database = AppDatabase.getDatabase(application)
    private val userDao = database.userDao()
    private val repository = BoxRepository(database.boxDao(), userDao)

    // Current logged-in user
    private val _currentUser = MutableStateFlow<UserAccount?>(null)
    val currentUser: StateFlow<UserAccount?> = _currentUser.asStateFlow()

    // Sync state states
    private val _isSyncing = MutableStateFlow(false)
    val isSyncing: StateFlow<Boolean> = _isSyncing.asStateFlow()

    private val _lastSyncTime = MutableStateFlow<String>("")
    val lastSyncTime: StateFlow<String> = _lastSyncTime.asStateFlow()

    // All registered users (for approval simulation panel)
    val allUsers: StateFlow<List<UserAccount>> = userDao.getAllUsersFlow()
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = emptyList()
        )

    // Auth screen message/errors
    private val _authError = MutableStateFlow<String?>(null)
    val authError: StateFlow<String?> = _authError.asStateFlow()

    // Auth screen success status
    private val _authSuccessMessage = MutableStateFlow<String?>(null)
    val authSuccessMessage: StateFlow<String?> = _authSuccessMessage.asStateFlow()

    // UI state navigation tab
    private val _currentTab = MutableStateFlow("Inicio")
    val currentTab: StateFlow<String> = _currentTab.asStateFlow()

    // Trace camera flow - selected/scanned ID
    private val _scannedBoxId = MutableStateFlow<String?>(null)
    val scannedBoxId: StateFlow<String?> = _scannedBoxId.asStateFlow()

    // Tracing status updates
    private val _traceMessage = MutableStateFlow<String?>(null)
    val traceMessage: StateFlow<String?> = _traceMessage.asStateFlow()

    // Manual inventory search query and filters
    private val _searchQuery = MutableStateFlow("")
    val searchQuery: StateFlow<String> = _searchQuery.asStateFlow()

    private val _selectedSpecialty = MutableStateFlow<String?>("Todas")
    val selectedSpecialty: StateFlow<String?> = _selectedSpecialty.asStateFlow()

    private val _selectedLocationFilter = MutableStateFlow<String?>("Todas")
    val selectedLocationFilter: StateFlow<String?> = _selectedLocationFilter.asStateFlow()

    // Expose all boxes from database
    val allBoxes: StateFlow<List<SurgicalBox>> = repository.allBoxes
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = emptyList()
        )

    // Expose recent movement logs
    val recentLogs: StateFlow<List<MovementLog>> = repository.recentLogs
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = emptyList()
        )

    init {
        // Seed mock database if empty
        viewModelScope.launch {
            repository.allBoxes.first().let { list ->
                if (list.isEmpty()) {
                    repository.seedMockDatabaseIfEmpty()
                }
            }
            // Seed default approved operator (Luis Aliaga)
            val defaultAdmin = userDao.getUserByEmail("luisaliaga2e@gmail.com")
            if (defaultAdmin == null) {
                userDao.insertUser(
                    UserAccount(
                        email = "luisaliaga2e@gmail.com",
                        name = "Luis Aliaga",
                        role = "Administrador",
                        status = "APROBADO",
                        passwordHash = "luis123"
                    )
                )
            } else if (defaultAdmin.role == "Administrador de Esterilización") {
                userDao.updateUser(defaultAdmin.copy(role = "Administrador"))
            }

            // Sync with Supabase (keeps it 100% in sync of users, boxes, logs)
            triggerManualSync()

            // Start periodic sync with Supabase every 15 seconds!
            launch {
                while (true) {
                    kotlinx.coroutines.delay(15000)
                    try {
                        repository.syncAllWithSupabase()
                        val sdf = java.text.SimpleDateFormat("HH:mm", java.util.Locale.getDefault())
                        _lastSyncTime.value = sdf.format(java.util.Date())
                        android.util.Log.i("BoxViewModel", "Periodic background sync completed successfully")
                    } catch (e: Exception) {
                        android.util.Log.e("BoxViewModel", "Periodic sync error: ${e.message}")
                    }
                }
            }
        }
    }

    fun triggerManualSync() {
        if (_isSyncing.value) return
        viewModelScope.launch {
            _isSyncing.value = true
            try {
                repository.syncAllWithSupabase()
                val sdf = java.text.SimpleDateFormat("HH:mm", java.util.Locale.getDefault())
                _lastSyncTime.value = sdf.format(java.util.Date())
            } catch (e: Exception) {
                android.util.Log.e("BoxViewModel", "Manual sync error: ${e.message}")
            } finally {
                _isSyncing.value = false
            }
        }
    }

    fun selectTab(tab: String) {
        _currentTab.value = tab
    }

    fun login(email: String, passwordText: String, onNavigate: () -> Unit) {
        _authError.value = null
        _authSuccessMessage.value = null
        if (email.isBlank() || passwordText.isBlank()) {
            _authError.value = "Por favor ingrese correo y contraseña."
            return
        }
        viewModelScope.launch {
            // First perform a quick sync with Supabase to make sure we have the latest user approval status!
            _isSyncing.value = true
            try {
                repository.syncAllWithSupabase()
                val sdf = java.text.SimpleDateFormat("HH:mm", java.util.Locale.getDefault())
                _lastSyncTime.value = sdf.format(java.util.Date())
            } catch (e: Exception) {
                android.util.Log.e("BoxViewModel", "Pre-login sync error: ${e.message}")
            } finally {
                _isSyncing.value = false
            }

            val user = userDao.getUserByEmail(email.trim().lowercase())
            if (user == null) {
                _authError.value = "Usuario no registrado."
            } else if (user.passwordHash != passwordText) {
                _authError.value = "Contraseña incorrecta."
            } else if (user.status == "PENDIENTE") {
                _authError.value = "Tu cuenta está pendiente de aprobación por el administrador en Supabase."
            } else {
                _currentUser.value = user
                _authError.value = null
                onNavigate()
            }
        }
    }

    fun register(name: String, email: String, role: String, passwordText: String) {
        _authError.value = null
        _authSuccessMessage.value = null
        if (name.isBlank() || email.isBlank() || role.isBlank() || passwordText.isBlank()) {
            _authError.value = "Por favor complete todos los campos."
            return
        }
        viewModelScope.launch {
            val existing = userDao.getUserByEmail(email.trim().lowercase())
            if (existing != null) {
                _authError.value = "El correo ya está registrado."
                return@launch
            }

            // New user account is pending approval by default
            val newUser = UserAccount(
                email = email.trim().lowercase(),
                name = name.trim(),
                role = role,
                status = "PENDIENTE",
                passwordHash = passwordText
            )
            userDao.insertUser(newUser)

            // Sync with Supabase asynchronously
            try {
                com.example.db.SupabaseClient.service.upsertUser(newUser)
                android.util.Log.i("BoxViewModel", "Registered and pushed user ${newUser.email} to Supabase")
            } catch (e: Exception) {
                android.util.Log.e("BoxViewModel", "Supabase user register fail: ${e.message}")
            }

            _authSuccessMessage.value = "Registro exitoso. Tu cuenta se ha registrado con estado 'Pendiente de Aprobación' por motivos de seguridad. El administrador Luis Aliaga debe activar tu perfil para que puedas ingresar."
        }
    }

    fun approveUser(email: String) {
        viewModelScope.launch {
            userDao.updateUserStatus(email, "APROBADO")
            try {
                com.example.db.SupabaseClient.service.patchUser("eq.$email", mapOf("status" to "APROBADO"))
                android.util.Log.i("BoxViewModel", "Approved and synced user $email on Supabase")
            } catch (e: Exception) {
                android.util.Log.e("BoxViewModel", "Supabase post-approve fail: ${e.message}")
            }
        }
    }

    fun rejectUser(email: String) {
        viewModelScope.launch {
            userDao.updateUserStatus(email, "PENDIENTE")
            try {
                com.example.db.SupabaseClient.service.patchUser("eq.$email", mapOf("status" to "PENDIENTE"))
                android.util.Log.i("BoxViewModel", "Rejected and synced user $email on Supabase")
            } catch (e: Exception) {
                android.util.Log.e("BoxViewModel", "Supabase post-reject fail: ${e.message}")
            }
        }
    }

    fun logout() {
        _currentUser.value = null
        _authError.value = null
        _authSuccessMessage.value = null
    }

    fun clearAuthMessages() {
        _authError.value = null
        _authSuccessMessage.value = null
    }

    fun setScannedBoxId(id: String?) {
        _scannedBoxId.value = id
        _traceMessage.value = null
    }

    fun setSearchQuery(query: String) {
        _searchQuery.value = query
    }

    fun setSelectedSpecialty(spec: String?) {
        _selectedSpecialty.value = spec
    }

    fun setSelectedLocationFilter(loc: String?) {
        _selectedLocationFilter.value = loc
    }

    fun moveSurgicalBox(boxId: String, targetLocation: String, isUrgent: Boolean) {
        viewModelScope.launch {
            try {
                val operatorName = _currentUser.value?.name ?: "Luis Aliaga"
                repository.updateLocation(boxId, targetLocation, isUrgent, operatorName)
                _traceMessage.value = "Ubicación de $boxId registrada exitosamente a: $targetLocation"
            } catch (e: Exception) {
                _traceMessage.value = "Error al mover caja: ${e.message}"
            }
        }
    }

    fun createAndAddSurgicalBox(
        id: String,
        name: String,
        specialty: String,
        piecesExpected: Int,
        onSuccess: () -> Unit,
        onError: (String) -> Unit
    ) {
        if (name.isBlank() || specialty.isBlank() || id.isBlank()) {
            onError("Por favor complete todos los campos obligatorios.")
            return
        }
        val uppercaseId = id.trim().uppercase()
        viewModelScope.launch {
            val existing = repository.getBoxById(uppercaseId)
            if (existing != null) {
                onError("Ya existe un instrumental con el código: $uppercaseId")
                return@launch
            }

            val curUser = _currentUser.value?.email ?: "luisaliaga2e@gmail.com"
            val newBox = SurgicalBox(
                id = uppercaseId,
                name = name.trim().uppercase(),
                specialty = specialty.trim(),
                centerId = "RED_SALUD_TEMUCO",
                status = "revision",
                currentLocation = "Recepción de material",
                piecesExpected = piecesExpected,
                piecesActual = piecesExpected,
                boxStatus = "COMPLETA",
                isOperational = true,
                lastUpdatedBy = curUser
            )

            try {
                repository.addNewBox(newBox)
                onSuccess()
            } catch (e: Exception) {
                onError("Error al agregar instrumental: ${e.message}")
            }
        }
    }
    
    fun clearMessage() {
        _traceMessage.value = null
    }
}
