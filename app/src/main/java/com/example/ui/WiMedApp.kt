package com.example.ui

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.R
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.foundation.Image
import android.graphics.Bitmap
import android.graphics.Color as AndroidColor
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.MultiFormatReader
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeWriter
import com.example.db.SurgicalBox
import com.example.db.MovementLog
import com.example.db.UserAccount
import java.text.SimpleDateFormat
import java.util.*

// Sleek Premium Dark Medical Colors
val DarkDeepBg = Color(0xFF0F172A)        // Slate 900 Deep Blue-Grey
val DeepIndigoBg = Color(0xFF0B0F19)      // Slate 950 Deepest Blue-Grey
val GlassCardBg = Color(0xFF1E293B)       // Slate 800 for card backgrounds
val GlassBorder = Color(0xFF334155)       // Slate 700 subtle border
val ActiveGlowingCyan = Color(0xFF22D3EE) // Bright Turquoise/Cyan
val RedUrgency = Color(0xFFEF4444)        // Bright Red for urgency
val ThemeCream = Color(0xFF1E293B)        // Slate 800 container background
val DeepPurpleDark = Color(0xFF0B0F19)     // Nested list item background
val SleekTextDark = Color(0xFFF1F5F9)     // Slate 100 Main text color
val SleekTextMuted = Color(0xFF94A3B8)    // Slate 400 Muted text color

// Possible locations
val LOCATIONS = listOf(
    "Pabellón 1", "Pabellón 2", "Pabellón 3", "Pabellón 4",
    "Pabellón 5", "Pabellón 6", "Pabellón 7", "Pabellón 8",
    "Recepción de material", "Área lavado", "Área armado",
    "En proceso", "Central estéril", "Bodega estéril", "Detenida/Fuera de servicio"
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WiMedApp(viewModel: BoxViewModel = viewModel()) {
    val currentUser by viewModel.currentUser.collectAsState()
    val allUsers by viewModel.allUsers.collectAsState()
    val currentTab by viewModel.currentTab.collectAsState()
    val allBoxes by viewModel.allBoxes.collectAsState()
    val recentLogs by viewModel.recentLogs.collectAsState()
    val scannedBoxId by viewModel.scannedBoxId.collectAsState()
    val traceMessage by viewModel.traceMessage.collectAsState()

    // Base background gradient for Cosmic Atmosphere
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    colors = listOf(DarkDeepBg, DeepIndigoBg, DeepPurpleDark)
                )
            )
    ) {
        if (currentUser == null) {
            AuthScreen(viewModel = viewModel)
        } else {
            Scaffold(
                containerColor = Color.Transparent,
                contentColor = SleekTextDark,
                bottomBar = {
                    WiMedBottomNavigationBar(
                        selectedTab = currentTab,
                        onTabSelected = { viewModel.selectTab(it) }
                    )
                },
                modifier = Modifier.fillMaxSize().navigationBarsPadding()
            ) { innerPadding ->
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(innerPadding)
                ) {
                    Crossfade(targetState = currentTab, label = "ScreenTransition") { tab ->
                        when (tab) {
                            "Inicio" -> DashboardScreen(
                                boxes = allBoxes,
                                viewModel = viewModel,
                                onTraceRequest = {
                                    viewModel.selectTab("Buscar")
                                }
                            )
                            "Inventario" -> InventoryScreen(
                                boxes = allBoxes,
                                viewModel = viewModel
                            )
                            "Buscar" -> TraceabilityScreen(
                                boxes = allBoxes,
                                scannedBoxId = scannedBoxId,
                                traceMessage = traceMessage,
                                viewModel = viewModel
                            )
                            "Pabellon" -> PavilionScreen(
                                boxes = allBoxes,
                                viewModel = viewModel
                            )
                            "Mi Perfil" -> ProfileScreen(
                                boxes = allBoxes,
                                logs = recentLogs,
                                currentUser = currentUser,
                                allUsers = allUsers,
                                viewModel = viewModel
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun WiMedBottomNavigationBar(
    selectedTab: String,
    onTabSelected: (String) -> Unit
) {
    // Custom Designed Navigation Bar matching the WiMed mockup style
    Surface(
        color = DeepIndigoBg,
        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp),
        border = BorderStroke(1.dp, GlassBorder),
        tonalElevation = 8.dp,
        modifier = Modifier
            .fillMaxWidth()
            .height(72.dp)
            .windowInsetsPadding(WindowInsets.navigationBars)
    ) {
        Row(
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.fillMaxSize()
        ) {
            val tabs = listOf(
                NavigationTabItem("Inicio", Icons.Default.Home, "Inicio"),
                NavigationTabItem("Inventario", Icons.Default.Inventory2, "Inventario"),
                NavigationTabItem("Buscar", Icons.Default.QrCodeScanner, "Buscar"),
                NavigationTabItem("Pabellon", Icons.Default.MedicalServices, "Pabellon"),
                NavigationTabItem("Mi Perfil", Icons.Default.AccountCircle, "Mi Perfil")
            )

            tabs.forEach { item ->
                val isSelected = selectedTab == item.id
                val tint by animateColorAsState(
                    targetValue = if (isSelected) ActiveGlowingCyan else SleekTextMuted,
                    label = "TintAnimation"
                )
                val scale by animateFloatAsState(
                    targetValue = if (isSelected) 1.15f else 1.0f,
                    label = "ScaleAnimation"
                )

                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center,
                    modifier = Modifier
                        .testTag("nav_tab_${item.id.lowercase()}")
                        .clickable { onTabSelected(item.id) }
                        .padding(horizontal = 12.dp, vertical = 6.dp)
                ) {
                    Icon(
                        imageVector = item.icon,
                        contentDescription = item.label,
                        tint = tint,
                        modifier = Modifier
                            .size(if (item.id == "Buscar") 32.dp else 24.dp)
                            .drawBehind {
                                if (isSelected) {
                                    // Subtle neon glow behind selected item
                                    drawCircle(
                                        color = ActiveGlowingCyan.copy(alpha = 0.15f),
                                        radius = size.minDimension * 0.9f
                                    )
                                }
                            }
                    )
                    Spacer(modifier = Modifier.height(2.dp))
                    Text(
                        text = item.label,
                        color = tint,
                        fontSize = 11.sp,
                        fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                        fontFamily = FontFamily.SansSerif
                    )
                }
            }
        }
    }
}

data class NavigationTabItem(val id: String, val icon: ImageVector, val label: String)

@Composable
fun DashboardScreen(
    boxes: List<SurgicalBox>,
    viewModel: BoxViewModel,
    onTraceRequest: () -> Unit
) {
    val isSyncing by viewModel.isSyncing.collectAsState()
    val lastSyncTime by viewModel.lastSyncTime.collectAsState()

    // Collect calculations for the requested panels
    val boxesInPabellones = boxes.filter { it.currentLocation.contains("Pabellón") }
    val boxesInProceso = boxes.filter { it.currentLocation == "En proceso" }
    val urgentReprocesses = boxes.filter { it.isUrgentReprocess == true && it.currentLocation == "Recepción de material" }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        item {
            Spacer(modifier = Modifier.height(24.dp))
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth()
            ) {
                Column {
                    Text(
                        text = "WiMed",
                        color = SleekTextDark,
                        fontSize = 32.sp,
                        fontWeight = FontWeight.Black,
                        fontFamily = FontFamily.SansSerif
                    )
                    Text(
                        text = "Trazabilidad de Instrumental Quirúrgico",
                        color = SleekTextMuted,
                        fontSize = 14.sp
                    )
                }
                Box(
                    modifier = Modifier
                        .size(48.dp)
                        .clip(CircleShape)
                        .background(DeepIndigoBg)
                        .border(1.5.dp, ActiveGlowingCyan.copy(alpha = 0.3f), CircleShape),
                    contentAlignment = Alignment.Center
                ) {
                    Image(
                        painter = painterResource(id = R.drawable.img_wimed_logo_1780971683154),
                        contentDescription = "WiMed App Logo",
                        modifier = Modifier.size(38.dp)
                    )
                }
            }

            // Real-time synchronization indicator pill with manual update trigger
            Spacer(modifier = Modifier.height(12.dp))
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier
                    .clip(RoundedCornerShape(12.dp))
                    .background(if (isSyncing) ActiveGlowingCyan.copy(alpha = 0.12f) else GlassCardBg.copy(alpha = 0.8f))
                    .border(
                        1.dp,
                        if (isSyncing) ActiveGlowingCyan.copy(alpha = 0.4f) else GlassBorder.copy(alpha = 0.6f),
                        RoundedCornerShape(12.dp)
                    )
                    .clickable { viewModel.triggerManualSync() }
                    .padding(horizontal = 10.dp, vertical = 6.dp)
            ) {
                Icon(
                    imageVector = Icons.Default.Refresh,
                    contentDescription = "Syncer status",
                    tint = if (isSyncing) ActiveGlowingCyan else SleekTextMuted,
                    modifier = Modifier.size(13.dp)
                )
                Text(
                    text = if (isSyncing) "Sincronizando con Supabase..." else "Sincronizado Supabase • ${if (lastSyncTime.isBlank()) "al día" else lastSyncTime}",
                    color = if (isSyncing) ActiveGlowingCyan else SleekTextDark,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold
                )
                if (!isSyncing) {
                    Spacer(modifier = Modifier.width(4.dp))
                    Text(
                        text = "Actualizar ahora",
                        color = ActiveGlowingCyan,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        textDecoration = TextDecoration.Underline
                    )
                }
            }
        }

        // Rediseño del Botón de Trazar: Centrado, masivo y atractivo, con sombra de acento
        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = GlassCardBg),
                shape = RoundedCornerShape(24.dp),
                border = BorderStroke(1.dp, GlassBorder),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 4.dp)
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 24.dp, vertical = 28.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.MedicalServices,
                        contentDescription = "Medical Scanner Indicator",
                        tint = ActiveGlowingCyan.copy(alpha = 0.35f),
                        modifier = Modifier.size(36.dp)
                    )
                    Spacer(modifier = Modifier.height(10.dp))
                    Text(
                        text = "SISTEMA DE TRAZABILIDAD QUIRÚRGICA",
                        color = SleekTextMuted,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        letterSpacing = 1.8.sp,
                        textAlign = TextAlign.Center
                    )
                    Spacer(modifier = Modifier.height(20.dp))
                    Button(
                        onClick = onTraceRequest,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = ActiveGlowingCyan,
                            contentColor = Color(0xFF020617)
                        ),
                        shape = RoundedCornerShape(18.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(64.dp)
                            .shadow(
                                elevation = 12.dp,
                                shape = RoundedCornerShape(18.dp),
                                clip = false,
                                ambientColor = ActiveGlowingCyan.copy(alpha = 0.6f),
                                spotColor = ActiveGlowingCyan.copy(alpha = 0.6f)
                            )
                            .testTag("trazar_primary_button")
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.Center,
                            modifier = Modifier.fillMaxSize()
                        ) {
                            Icon(
                                imageVector = Icons.Default.QrCodeScanner,
                                contentDescription = "Scan icon",
                                tint = Color(0xFF020617),
                                modifier = Modifier.size(26.dp)
                            )
                            Spacer(modifier = Modifier.width(10.dp))
                            Text(
                                text = "TRAZAR INSTRUMENTAL",
                                fontSize = 16.sp,
                                fontWeight = FontWeight.ExtraBold,
                                letterSpacing = 1.0.sp
                            )
                        }
                    }
                }
            }
        }

        item {
            Text(
                text = "RESUMEN DE INVENTARIO",
                fontWeight = FontWeight.ExtraBold,
                fontSize = 12.sp,
                letterSpacing = 1.8.sp,
                color = SleekTextMuted,
                modifier = Modifier.padding(top = 16.dp, bottom = 4.dp)
            )
        }

        item {
            // Total Cajas Card
            Card(
                colors = CardDefaults.cardColors(containerColor = GlassCardBg),
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, GlassBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            imageVector = Icons.Default.AllInbox,
                            contentDescription = "Total Cajas",
                            tint = ActiveGlowingCyan,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            "Total Cajas en Sistema",
                            fontSize = 12.sp,
                            color = SleekTextMuted,
                            fontWeight = FontWeight.Bold
                        )
                    }
                    Spacer(modifier = Modifier.height(10.dp))
                    Text(
                         text = "${boxes.size} cajas",
                         fontSize = 24.sp,
                         fontWeight = FontWeight.Bold,
                         color = SleekTextDark
                    )
                }
            }
        }

        item {
            Text(
                text = "CENTRO OPERACIONAL",
                fontWeight = FontWeight.ExtraBold,
                fontSize = 12.sp,
                letterSpacing = 1.8.sp,
                color = SleekTextMuted,
                modifier = Modifier.padding(top = 16.dp, bottom = 4.dp)
            )
        }

        // Row of Stats: Total boxes, Operating boxes
        item {
            Row(
                horizontalArrangement = Arrangement.spacedBy(16.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Card(
                    colors = CardDefaults.cardColors(containerColor = GlassCardBg),
                    shape = RoundedCornerShape(20.dp),
                    border = BorderStroke(1.dp, GlassBorder),
                    modifier = Modifier.weight(1f)
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
                            Icon(
                                imageVector = Icons.Default.Layers,
                                contentDescription = "Inventory",
                                tint = ActiveGlowingCyan,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                "En Pabellones",
                                fontSize = 12.sp,
                                color = SleekTextMuted,
                                fontWeight = FontWeight.Bold
                            )
                        }
                        Spacer(modifier = Modifier.height(10.dp))
                        Text(
                            text = "${boxes.count { it.currentLocation.startsWith("Pabellón") }}",
                            fontSize = 32.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = SleekTextDark,
                            textAlign = TextAlign.Center
                        )
                    }
                }

                Card(
                    colors = CardDefaults.cardColors(containerColor = GlassCardBg),
                    shape = RoundedCornerShape(20.dp),
                    border = BorderStroke(1.dp, GlassBorder),
                    modifier = Modifier.weight(1f)
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
                            Icon(
                                imageVector = Icons.Default.PlayArrow,
                                contentDescription = "In use",
                                tint = ActiveGlowingCyan,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                "En Proceso",
                                fontSize = 12.sp,
                                color = SleekTextMuted,
                                fontWeight = FontWeight.Bold
                            )
                        }
                        Spacer(modifier = Modifier.height(10.dp))
                        Text(
                            text = "${boxes.count { it.currentLocation == "En proceso" }}",
                            fontSize = 32.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = SleekTextDark,
                            textAlign = TextAlign.Center
                        )
                    }
                }
            }
        }

        // PANEL 1: Cajas en Pabellones (1 al 8)
        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = GlassCardBg),
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, GlassBorder),
                modifier = Modifier.fillMaxWidth().testTag("panel_pabellones")
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Default.MeetingRoom,
                                contentDescription = "Pabellones",
                                tint = ActiveGlowingCyan,
                                modifier = Modifier.size(24.dp)
                              )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = "En Pabellones (1 al 8)",
                                fontSize = 16.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = SleekTextDark
                            )
                        }
                        Badge(
                            containerColor = ThemeCream,
                            contentColor = ActiveGlowingCyan,
                            modifier = Modifier.scale(1.2f)
                        ) {
                            Text(
                                text = "${boxesInPabellones.size} cajas",
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(12.dp))

                    if (boxesInPabellones.isEmpty()) {
                        Text(
                            text = "No hay cajas instrumentales en pabellones actualmente.",
                            fontSize = 12.sp,
                            color = SleekTextMuted,
                            modifier = Modifier.padding(vertical = 4.dp)
                        )
                    } else {
                        // Display mini indicators of boxes distributed in rooms
                        Row(
                            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            (1..8).forEach { roomNum ->
                                val countInRoom = boxesInPabellones.count { it.currentLocation == "Pabellón $roomNum" }
                                Surface(
                                    color = if (countInRoom > 0) ThemeCream else DeepIndigoBg,
                                    shape = RoundedCornerShape(12.dp),
                                    border = BorderStroke(1.dp, if (countInRoom > 0) ActiveGlowingCyan else GlassBorder),
                                    modifier = Modifier.width(76.dp).padding(vertical = 2.dp)
                                ) {
                                    Column(
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        modifier = Modifier.padding(8.dp).clickable {
                                            viewModel.setSelectedLocationFilter("Pabellón $roomNum")
                                            viewModel.selectTab("Inventario")
                                        }
                                    ) {
                                        Text("PAB $roomNum", fontSize = 10.sp, color = SleekTextMuted)
                                        Text("$countInRoom", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = if (countInRoom > 0) ActiveGlowingCyan else SleekTextDark)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // PANEL 2: En Proceso (Autoclave o Peróxido)
        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = GlassCardBg),
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, GlassBorder),
                modifier = Modifier.fillMaxWidth().testTag("panel_en_proceso")
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Default.HourglassEmpty,
                                contentDescription = "En Proceso",
                                tint = ActiveGlowingCyan,
                                modifier = Modifier.size(24.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = "En Proceso (Autoclave/Peróxido)",
                                fontSize = 16.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = SleekTextDark
                            )
                        }
                        
                        Badge(
                            containerColor = ThemeCream,
                            contentColor = ActiveGlowingCyan,
                            modifier = Modifier.scale(1.2f)
                        ) {
                            Text(
                                text = "${boxesInProceso.size} cajas",
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(10.dp))

                    if (boxesInProceso.isEmpty()) {
                        Text(
                            text = "No hay cajas instrumentales en ciclo de esterilización.",
                            fontSize = 12.sp,
                            color = SleekTextMuted
                        )
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            boxesInProceso.take(3).forEach { box ->
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .background(DeepPurpleDark, RoundedCornerShape(8.dp))
                                        .padding(8.dp)
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Icon(
                                            imageVector = Icons.Default.Cached,
                                            contentDescription = "Spin cycle",
                                            tint = ActiveGlowingCyan,
                                            modifier = Modifier.size(16.dp)
                                        )
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text(
                                            text = box.name,
                                            color = SleekTextDark,
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.Medium,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                            modifier = Modifier.width(180.dp)
                                        )
                                    }
                                    Text(
                                        text = box.specialty,
                                        fontSize = 11.sp,
                                        color = SleekTextMuted
                                    )
                                }
                            }
                            if (boxesInProceso.size > 3) {
                                Text(
                                    text = "+ Ver las ${boxesInProceso.size - 3} restantes en inventario",
                                    fontSize = 12.sp,
                                    color = ActiveGlowingCyan,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier
                                        .padding(top = 4.dp)
                                        .clickable {
                                            viewModel.setSelectedLocationFilter("En proceso")
                                            viewModel.selectTab("Inventario")
                                        }
                                )
                            }
                        }
                    }
                }
            }
        }

        // PANEL 3: Reprocesos de Instrumental Urgente
        item {
            Card(
                colors = CardDefaults.cardColors(
                    containerColor = if (urgentReprocesses.isNotEmpty()) Color(0xFF2D1616) else GlassCardBg
                ),
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, if (urgentReprocesses.isNotEmpty()) Color(0xFFEF4444).copy(alpha = 0.5f) else GlassBorder),
                modifier = Modifier.fillMaxWidth().testTag("panel_reprocesos_urgente")
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Default.Warning,
                                contentDescription = "Urgencias",
                                tint = if (urgentReprocesses.isNotEmpty()) RedUrgency else SleekTextMuted,
                                modifier = Modifier.size(24.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = "Reprocesos de Instrumental",
                                fontSize = 16.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (urgentReprocesses.isNotEmpty()) Color(0xFFFCA5A5) else SleekTextDark
                            )
                        }
                        
                        if (urgentReprocesses.isNotEmpty()) {
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(RedUrgency)
                                    .padding(horizontal = 8.dp, vertical = 2.dp)
                            ) {
                                Text(
                                    text = "SOS",
                                    color = Color.White,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Black
                                )
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(12.dp))

                    if (urgentReprocesses.isEmpty()) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.padding(vertical = 4.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Default.CheckCircle,
                                contentDescription = "Clear",
                                tint = Color(0xFF10B981),
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(
                                text = "Sin reprocesos urgentes en cola. Buen desempeño.",
                                fontSize = 13.sp,
                                color = SleekTextMuted
                            )
                        }
                    } else {
                        // List out all urgent items in Recepción
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            urgentReprocesses.forEach { box ->
                                Surface(
                                    color = DeepIndigoBg.copy(alpha = 0.6f),
                                    shape = RoundedCornerShape(12.dp),
                                    border = BorderStroke(1.dp, RedUrgency.copy(alpha = 0.35f)),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Row(
                                        modifier = Modifier.padding(12.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Row(verticalAlignment = Alignment.CenterVertically) {
                                                Box(
                                                    modifier = Modifier
                                                        .size(6.dp)
                                                        .clip(CircleShape)
                                                        .background(RedUrgency)
                                                )
                                                Spacer(modifier = Modifier.width(6.dp))
                                                Text(
                                                    text = box.id,
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = RedUrgency
                                                )
                                            }
                                            Text(
                                                text = box.name,
                                                fontSize = 14.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = SleekTextDark,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                            Text(
                                                text = "Recibida en Recepción - Urgente",
                                                fontSize = 11.sp,
                                                color = SleekTextMuted
                                            )
                                        }

                                        Button(
                                            onClick = {
                                                viewModel.setScannedBoxId(box.id)
                                                viewModel.selectTab("Buscar")
                                            },
                                            colors = ButtonDefaults.buttonColors(
                                                containerColor = RedUrgency,
                                                contentColor = Color.White
                                            ),
                                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 2.dp),
                                            shape = RoundedCornerShape(8.dp),
                                            modifier = Modifier.height(32.dp)
                                        ) {
                                            Text("Surtir", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        item {
            Spacer(modifier = Modifier.height(30.dp))
        }
    }
}

@Composable
fun CustomInstrumentsBlueprintCanvas() {
    Canvas(modifier = Modifier.fillMaxSize()) {
        val width = size.width
        val height = size.height

        // Draw background grids in very thin glow
        val gridStep = 40.dp.toPx()
        for (x in 0 until (width / gridStep).toInt()) {
            drawLine(
                color = Color(0x0F00FFCC),
                start = androidx.compose.ui.geometry.Offset(x * gridStep, 0f),
                end = androidx.compose.ui.geometry.Offset(x * gridStep, height),
                strokeWidth = 1f
            )
        }
        for (y in 0 until (height / gridStep).toInt()) {
            drawLine(
                color = Color(0x0F00FFCC),
                start = androidx.compose.ui.geometry.Offset(0f, y * gridStep),
                end = androidx.compose.ui.geometry.Offset(width, y * gridStep),
                strokeWidth = 1f
            )
        }

        // Draw stylish medical nodes & circular scan elements
        drawCircle(
            color = Color(0x1900FFCC),
            radius = 120.dp.toPx(),
            center = androidx.compose.ui.geometry.Offset(width * 0.75f, height * 0.45f)
        )
        drawCircle(
            color = ActiveGlowingCyan,
            radius = 4.dp.toPx(),
            center = androidx.compose.ui.geometry.Offset(width * 0.75f, height * 0.45f)
        )

        // Draw some tech lines to represent connectivity
        val linePath = Path().apply {
            moveTo(width * 0.1f, height * 0.3f)
            lineTo(width * 0.4f, height * 0.3f)
            lineTo(width * 0.5f, height * 0.5f)
            lineTo(width * 0.75f, height * 0.45f)
        }
        drawPath(
            path = linePath,
            color = Color(0x4D00FFCC),
            style = Stroke(width = 2.0.dp.toPx())
        )

        // Draw mock scalpel/instrument blueprint path
        val scalpelPath = Path().apply {
            moveTo(width * 0.25f, height * 0.55f)
            lineTo(width * 0.42f, height * 0.35f)
            lineTo(width * 0.44f, height * 0.33f)
            lineTo(width * 0.45f, height * 0.34f)
            lineTo(width * 0.43f, height * 0.38f)
            lineTo(width * 0.28f, height * 0.58f)
            close()
        }
        drawPath(
            path = scalpelPath,
            color = Color(0x80C0B0FF),
            style = Stroke(width = 1.5.dp.toPx())
        )
        
        // Draw crosshair scan brackets at the center
        val bracketSize = 25.dp.toPx()
        val centerX = width * 0.75f
        val centerY = height * 0.45f
        
        // Top Left Bracket
        drawLine(Color(0xFF00FFCC), androidx.compose.ui.geometry.Offset(centerX - bracketSize, centerY - bracketSize), androidx.compose.ui.geometry.Offset(centerX - bracketSize + 10.dp.toPx(), centerY - bracketSize), strokeWidth = 3f)
        drawLine(Color(0xFF00FFCC), androidx.compose.ui.geometry.Offset(centerX - bracketSize, centerY - bracketSize), androidx.compose.ui.geometry.Offset(centerX - bracketSize, centerY - bracketSize + 10.dp.toPx()), strokeWidth = 3f)

        // Bottom Right Bracket
        drawLine(Color(0xFF00FFCC), androidx.compose.ui.geometry.Offset(centerX + bracketSize, centerY + bracketSize), androidx.compose.ui.geometry.Offset(centerX + bracketSize - 10.dp.toPx(), centerY + bracketSize), strokeWidth = 3f)
        drawLine(Color(0xFF00FFCC), androidx.compose.ui.geometry.Offset(centerX + bracketSize, centerY + bracketSize), androidx.compose.ui.geometry.Offset(centerX + bracketSize, centerY + bracketSize - 10.dp.toPx()), strokeWidth = 3f)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun InventoryScreen(
    boxes: List<SurgicalBox>,
    viewModel: BoxViewModel
) {
    val searchQuery by viewModel.searchQuery.collectAsState()
    val selectedSpecialty by viewModel.selectedSpecialty.collectAsState()
    val selectedLocationFilter by viewModel.selectedLocationFilter.collectAsState()

    var showQrDialogBox by remember { mutableStateOf<SurgicalBox?>(null) }
    var showAddBoxDialog by remember { mutableStateOf(false) }

    if (showQrDialogBox != null) {
        QrCodeGeneratorDialog(
            box = showQrDialogBox!!,
            onDismiss = { showQrDialogBox = null }
        )
    }

    // Filter boxes
    val filteredBoxes = boxes.filter { box ->
        val matchesSearch = box.id.contains(searchQuery, ignoreCase = true) ||
                box.name.contains(searchQuery, ignoreCase = true)
        val matchesSpecialty = selectedSpecialty == "Todas" || box.specialty == selectedSpecialty
        val matchesLocation = selectedLocationFilter == "Todas" || box.currentLocation == selectedLocationFilter
        matchesSearch && matchesSpecialty && matchesLocation
    }

    val specialties = listOf("Todas") + boxes.map { it.specialty }.distinct().sorted()
    val locationFilters = listOf("Todas") + LOCATIONS

    if (showAddBoxDialog) {
        AddSurgicalBoxDialog(
            specialties = specialties,
            onDismiss = { showAddBoxDialog = false },
            onSaveSuccess = { newBox ->
                showAddBoxDialog = false
                showQrDialogBox = newBox
            },
            viewModel = viewModel
        )
    }

    Box(modifier = Modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 20.dp)
        ) {
            Spacer(modifier = Modifier.height(24.dp))
            Text(
                text = "Inventario Quirúrgico",
                fontSize = 24.sp,
                fontWeight = FontWeight.Bold,
                color = SleekTextDark
            )
            Text(
                text = "Busque de forma manual o filtre por área actual",
                fontSize = 13.sp,
                color = SleekTextMuted
            )

            Spacer(modifier = Modifier.height(16.dp))

            // Search Bar Text Field
            OutlinedTextField(
                value = searchQuery,
                onValueChange = { viewModel.setSearchQuery(it) },
                placeholder = { Text("Escriba ID o nombre de caja...", color = SleekTextMuted) },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = "Search", tint = SleekTextMuted) },
                trailingIcon = {
                    if (searchQuery.isNotEmpty()) {
                        IconButton(onClick = { viewModel.setSearchQuery("") }) {
                            Icon(Icons.Default.Clear, contentDescription = "Clear", tint = SleekTextMuted)
                        }
                    }
                },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedContainerColor = GlassCardBg,
                    unfocusedContainerColor = GlassCardBg,
                    focusedBorderColor = ActiveGlowingCyan,
                    unfocusedBorderColor = GlassBorder,
                    focusedTextColor = SleekTextDark,
                    unfocusedTextColor = SleekTextDark
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("inventory_search_input")
            )

            Spacer(modifier = Modifier.height(12.dp))

            // Specialty horizontal filter row
            Text("Especialidad:", fontSize = 12.sp, color = SleekTextMuted, fontWeight = FontWeight.Bold)
            Spacer(modifier = Modifier.height(4.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                specialties.forEach { spec ->
                    val isSelected = selectedSpecialty == spec
                    Surface(
                        color = if (isSelected) ActiveGlowingCyan else GlassCardBg,
                        shape = RoundedCornerShape(10.dp),
                        border = BorderStroke(1.dp, if (isSelected) ActiveGlowingCyan else GlassBorder),
                        modifier = Modifier.clickable { viewModel.setSelectedSpecialty(spec) }
                    ) {
                        Text(
                            text = spec ?: "",
                            color = if (isSelected) Color.White else SleekTextDark,
                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                            fontSize = 12.sp,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(8.dp))

            // Location filter row
            Text("Ubicación Actual:", fontSize = 12.sp, color = SleekTextMuted, fontWeight = FontWeight.Bold)
            Spacer(modifier = Modifier.height(4.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                locationFilters.forEach { loc ->
                    val isSelected = selectedLocationFilter == loc
                    Surface(
                        color = if (isSelected) ActiveGlowingCyan else GlassCardBg,
                        shape = RoundedCornerShape(10.dp),
                        border = BorderStroke(1.dp, if (isSelected) ActiveGlowingCyan else GlassBorder),
                        modifier = Modifier.clickable { viewModel.setSelectedLocationFilter(loc) }
                    ) {
                        Text(
                            text = loc ?: "",
                            color = if (isSelected) Color.White else SleekTextDark,
                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                            fontSize = 12.sp,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(16.dp))

            // Boxes List
            if (filteredBoxes.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f),
                    contentAlignment = Alignment.Center
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(
                            imageVector = Icons.Default.Inventory2,
                            contentDescription = "Empty",
                            tint = SleekTextMuted.copy(alpha = 0.4f),
                            modifier = Modifier.size(64.dp)
                        )
                        Spacer(modifier = Modifier.height(12.dp))
                        Text(
                            text = "Ninguna caja instrumental coincide con los filtros",
                            color = SleekTextMuted,
                            fontSize = 14.sp
                        )
                    }
                }
            } else {
                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier
                        .weight(1f)
                        .testTag("inventory_list")
                ) {
                    items(filteredBoxes, key = { it.id }) { box ->
                        SurgicalBoxCardItem(
                            box = box,
                            onQrClick = {
                                showQrDialogBox = box
                            },
                            onClick = {
                                viewModel.setScannedBoxId(box.id)
                                viewModel.selectTab("Buscar")
                            }
                        )
                    }
                }
            }
            Spacer(modifier = Modifier.height(16.dp))
        }

        // Beautiful floating action button inside the inventory screen to add new boxes/instrumentals
        FloatingActionButton(
            onClick = { showAddBoxDialog = true },
            containerColor = ActiveGlowingCyan,
            contentColor = DeepIndigoBg,
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(bottom = 20.dp, end = 20.dp)
                .testTag("add_box_fab")
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    imageVector = Icons.Default.Add,
                    contentDescription = "Registrar Instrumental",
                    modifier = Modifier.size(20.dp)
                )
                Spacer(modifier = Modifier.width(6.dp))
                Text(
                    "Registrar Caja",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AddSurgicalBoxDialog(
    specialties: List<String>,
    onDismiss: () -> Unit,
    onSaveSuccess: (SurgicalBox) -> Unit,
    viewModel: BoxViewModel
) {
    var id by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    val filteredSpecialties = remember(specialties) { specialties.filter { it != "Todas" } }
    var selectedSpecialty by remember { mutableStateOf(filteredSpecialties.firstOrNull() ?: "Cirugía") }
    var piecesText by remember { mutableStateOf("40") }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var isSaving by remember { mutableStateOf(false) }

    var expandedSpecialty by remember { mutableStateOf(false) }

    fun generateSuggestedId(spec: String): String {
        val prefix = when (spec) {
            "Cirugía" -> "WIM-C"
            "Ginecología" -> "WIM-G"
            "Maxilofacial" -> "WIM-M"
            "Oftalmología" -> "WIM-O"
            "Otorrinolaringología" -> "WIM-R"
            "Traumatología" -> "WIM-T"
            "Urología" -> "WIM-E"
            "Vascular" -> "WIM-V"
            "Ópticas" -> "WIM-OPT"
            else -> "WIM-X"
        }
        val randomNum = (100..999).random()
        return "$prefix$randomNum"
    }

    LaunchedEffect(selectedSpecialty) {
        if (id.isEmpty() || id.startsWith("WIM-")) {
            id = generateSuggestedId(selectedSpecialty)
        }
    }

    AlertDialog(
        onDismissRequest = { if (!isSaving) onDismiss() },
        confirmButton = {
            Button(
                onClick = {
                    if (name.isBlank()) {
                        errorMsg = "Por favor ingrese el nombre del instrumental."
                        return@Button
                    }
                    if (id.isBlank()) {
                        errorMsg = "Por favor ingrese o genere un código ID válido."
                        return@Button
                    }
                    val pieces = piecesText.toIntOrNull() ?: 40
                    isSaving = true
                    errorMsg = null
                    
                    viewModel.createAndAddSurgicalBox(
                        id = id,
                        name = name,
                        specialty = selectedSpecialty,
                        piecesExpected = pieces,
                        onSuccess = {
                            isSaving = false
                            val newBox = SurgicalBox(
                                id = id.trim().uppercase(),
                                name = name.trim().uppercase(),
                                specialty = selectedSpecialty,
                                centerId = "RED_SALUD_TEMUCO",
                                status = "revision",
                                currentLocation = "Recepción de material",
                                piecesExpected = pieces,
                                piecesActual = pieces,
                                boxStatus = "COMPLETA",
                                isOperational = true,
                                lastUpdatedBy = viewModel.currentUser.value?.email ?: "luisaliaga2e@gmail.com"
                            )
                            onSaveSuccess(newBox)
                        },
                        onError = { err ->
                            isSaving = false
                            errorMsg = err
                        }
                    )
                },
                colors = ButtonDefaults.buttonColors(
                    containerColor = ActiveGlowingCyan,
                    contentColor = DeepIndigoBg
                ),
                shape = RoundedCornerShape(10.dp),
                enabled = !isSaving,
                modifier = Modifier.testTag("submit_add_box_button")
            ) {
                if (isSaving) {
                    CircularProgressIndicator(modifier = Modifier.size(18.dp), color = DeepIndigoBg, strokeWidth = 2.dp)
                } else {
                    Text("Registrar y Crear QR", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                }
            }
        },
        dismissButton = {
            TextButton(
                onClick = onDismiss,
                enabled = !isSaving
            ) {
                Text("Cancelar", color = SleekTextMuted, fontSize = 13.sp)
            }
        },
        title = {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(
                    imageVector = Icons.Default.AddBox,
                    contentDescription = "Agregar caja",
                    tint = ActiveGlowingCyan,
                    modifier = Modifier.size(24.dp)
                )
                Text(
                    "Registrar Caja/Instrumental",
                    color = SleekTextDark,
                    fontWeight = FontWeight.Bold,
                    fontSize = 18.sp
                )
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text(
                    text = "Ingrese los datos del nuevo instrumental quirúrgico. Se guardará localmente con soporte offline y se sincronizará automáticamente.",
                    color = SleekTextMuted,
                    fontSize = 12.sp,
                    lineHeight = 16.sp
                )

                if (errorMsg != null) {
                    Text(
                        text = errorMsg!!,
                        color = RedUrgency,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(RedUrgency.copy(alpha = 0.1f), RoundedCornerShape(8.dp))
                            .padding(8.dp)
                    )
                }

                // Field 1: Name
                Text("Nombre del Instrumental *", color = SleekTextDark, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    placeholder = { Text("Ej: CAJA DE SUTURA MENOR N°4", color = SleekTextMuted) },
                    singleLine = true,
                    shape = RoundedCornerShape(10.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedContainerColor = GlassCardBg,
                        unfocusedContainerColor = GlassCardBg,
                        focusedBorderColor = ActiveGlowingCyan,
                        unfocusedBorderColor = GlassBorder,
                        focusedTextColor = SleekTextDark,
                        unfocusedTextColor = SleekTextDark
                    ),
                    modifier = Modifier.fillMaxWidth().testTag("add_box_name_input")
                )

                // Field 2: Specialty Select
                Text("Especialidad *", color = SleekTextDark, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                Box(modifier = Modifier.fillMaxWidth()) {
                    OutlinedTextField(
                        value = selectedSpecialty,
                        onValueChange = {},
                        readOnly = true,
                        trailingIcon = {
                            IconButton(onClick = { expandedSpecialty = true }) {
                                Icon(
                                    imageVector = Icons.Default.ArrowDropDown,
                                    contentDescription = "Dropdown",
                                    tint = ActiveGlowingCyan
                                )
                            }
                        },
                        shape = RoundedCornerShape(10.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedContainerColor = GlassCardBg,
                            unfocusedContainerColor = GlassCardBg,
                            focusedBorderColor = ActiveGlowingCyan,
                            unfocusedBorderColor = GlassBorder,
                            focusedTextColor = SleekTextDark,
                            unfocusedTextColor = SleekTextDark
                        ),
                        modifier = Modifier.fillMaxWidth().clickable { expandedSpecialty = true }
                    )
                    
                    DropdownMenu(
                        expanded = expandedSpecialty,
                        onDismissRequest = { expandedSpecialty = false },
                        modifier = Modifier
                            .fillMaxWidth(0.8f)
                            .background(GlassCardBg)
                            .border(1.dp, GlassBorder, RoundedCornerShape(8.dp))
                    ) {
                        filteredSpecialties.forEach { spec ->
                            DropdownMenuItem(
                                text = { Text(spec, color = SleekTextDark, fontSize = 14.sp) },
                                onClick = {
                                    selectedSpecialty = spec
                                    expandedSpecialty = false
                                }
                            )
                        }
                    }
                }

                // Field 3: Code/ID Input
                Text("Código de Identificación (ID) *", color = SleekTextDark, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                OutlinedTextField(
                    value = id,
                    onValueChange = { id = it },
                    placeholder = { Text("Ej: WIM-C520", color = SleekTextMuted) },
                    singleLine = true,
                    trailingIcon = {
                        TextButton(
                            onClick = { id = generateSuggestedId(selectedSpecialty) }
                        ) {
                            Text("Generar", color = ActiveGlowingCyan, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                    },
                    shape = RoundedCornerShape(10.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedContainerColor = GlassCardBg,
                        unfocusedContainerColor = GlassCardBg,
                        focusedBorderColor = ActiveGlowingCyan,
                        unfocusedBorderColor = GlassBorder,
                        focusedTextColor = SleekTextDark,
                        unfocusedTextColor = SleekTextDark
                    ),
                    modifier = Modifier.fillMaxWidth().testTag("add_box_id_input")
                )

                // Field 4: Pieces Expected
                Text("Cantidad de Piezas Esperadas", color = SleekTextDark, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                OutlinedTextField(
                    value = piecesText,
                    onValueChange = { piecesText = it },
                    placeholder = { Text("40", color = SleekTextMuted) },
                    singleLine = true,
                    shape = RoundedCornerShape(10.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedContainerColor = GlassCardBg,
                        unfocusedContainerColor = GlassCardBg,
                        focusedBorderColor = ActiveGlowingCyan,
                        unfocusedBorderColor = GlassBorder,
                        focusedTextColor = SleekTextDark,
                        unfocusedTextColor = SleekTextDark
                    ),
                    modifier = Modifier.fillMaxWidth().testTag("add_box_pieces_input")
                )
            }
        },
        containerColor = DeepIndigoBg,
        shape = RoundedCornerShape(20.dp)
    )
}

@Composable
fun QrCodeGeneratorDialog(
    box: SurgicalBox,
    onDismiss: () -> Unit
) {
    val qrBitmap = remember(box.id) { generateQRCodeBitmap(box.id, 400) }

    AlertDialog(
        onDismissRequest = onDismiss,
        confirmButton = {
            TextButton(
                onClick = onDismiss,
                modifier = Modifier.testTag("close_qr_dialog")
            ) {
                Text("Cerrar", color = ActiveGlowingCyan, fontWeight = FontWeight.Bold)
            }
        },
        title = {
            Text(
                "Etiqueta QR Generada",
                color = SleekTextDark,
                fontWeight = FontWeight.Bold,
                fontSize = 18.sp,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth()
            )
        },
        text = {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = "Asigne este código QR a la caja física para permitir su escaneo y rastreo en tiempo real.",
                    color = SleekTextMuted,
                    fontSize = 12.sp,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(bottom = 16.dp)
                )

                Box(
                    modifier = Modifier
                        .size(200.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(Color.White)
                        .padding(16.dp),
                    contentAlignment = Alignment.Center
                ) {
                    if (qrBitmap != null) {
                        Image(
                            bitmap = qrBitmap.asImageBitmap(),
                            contentDescription = "QR Code ${box.id}",
                            modifier = Modifier.fillMaxSize()
                        )
                    } else {
                        CircularProgressIndicator(color = ActiveGlowingCyan)
                    }
                }

                Spacer(modifier = Modifier.height(16.dp))
                
                Text(
                    text = box.name,
                    color = SleekTextDark,
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                    textAlign = TextAlign.Center
                )
                Text(
                    text = "ID: ${box.id}",
                    color = ActiveGlowingCyan,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 13.sp,
                    fontFamily = FontFamily.Monospace,
                    textAlign = TextAlign.Center
                )
                Text(
                    text = "Especialidad: ${box.specialty}",
                    color = SleekTextMuted,
                    fontSize = 11.sp,
                    textAlign = TextAlign.Center
                )
                
                Spacer(modifier = Modifier.height(12.dp))
                
                Button(
                    onClick = {
                        // Mock share action
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = GlassCardBg, contentColor = SleekTextDark),
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, GlassBorder),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(
                        imageVector = Icons.Default.Share,
                        contentDescription = "Share",
                        tint = ActiveGlowingCyan,
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text("Compartir / Guardar Etiqueta", fontSize = 13.sp, fontWeight = FontWeight.Bold)
                }
            }
        },
        containerColor = DeepIndigoBg,
        shape = RoundedCornerShape(24.dp)
    )
}

@Composable
fun SurgicalBoxCardItem(
    box: SurgicalBox,
    onQrClick: () -> Unit,
    onClick: () -> Unit
) {
    val isUrgent = box.isUrgentReprocess == true && box.currentLocation == "Recepción de material"

    Card(
        colors = CardDefaults.cardColors(containerColor = GlassCardBg),
        shape = RoundedCornerShape(12.dp),
        border = BorderStroke(1.dp, if (isUrgent) RedUrgency else GlassBorder),
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onClick() }
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 10.dp) // Highly compact padding
        ) {
            // Fila superior: [Código] [Nombre Instrumental] [Botón QR]
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth()
            ) {
                // Código/ID badge (Sleek rounded terminal font badge)
                Box(
                    modifier = Modifier
                        .size(32.dp)
                        .clip(RoundedCornerShape(6.dp))
                        .background(DeepPurpleDark),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = box.id.takeLast(3),
                        color = ActiveGlowingCyan,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace
                    )
                }

                Spacer(modifier = Modifier.width(10.dp))

                // Nombre Instrumental
                Text(
                    text = box.name,
                    color = SleekTextDark,
                    fontWeight = FontWeight.Bold,
                    fontSize = 14.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f) // Fills remaining space, ensures responsive sizing
                )

                Spacer(modifier = Modifier.width(6.dp))

                // Botón QR (+50% larger icon, 44x44 touch area, ripple effect, glass border)
                IconButton(
                    onClick = { onQrClick() },
                    modifier = Modifier
                        .size(44.dp) // Over 44x44 px touch area requirement
                        .clip(CircleShape)
                        .background(ActiveGlowingCyan.copy(alpha = 0.08f))
                        .border(1.dp, ActiveGlowingCyan.copy(alpha = 0.2f), CircleShape)
                ) {
                    Icon(
                        imageVector = Icons.Default.QrCode,
                        contentDescription = "Generar QR",
                        tint = ActiveGlowingCyan,
                        modifier = Modifier.size(24.dp) // Enlarged icon
                    )
                }
            }

            Spacer(modifier = Modifier.height(6.dp))

            // Fila secundaria: [Especialidad] [Status Badge]
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth()
            ) {
                // Especialidad - Horizontal styled medical chip badge
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(Color(0xFF1E293B))
                        .border(1.dp, GlassBorder, RoundedCornerShape(6.dp))
                        .padding(horizontal = 8.dp, vertical = 3.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Default.Category,
                            contentDescription = "Especialidad",
                            tint = SleekTextMuted,
                            modifier = Modifier.size(11.dp)
                        )
                        Text(
                            text = box.specialty,
                            color = SleekTextDark,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }

                if (!box.centerId.isNullOrBlank()) {
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = "•  ${box.centerId}",
                        color = SleekTextMuted,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Medium
                    )
                }

                Spacer(modifier = Modifier.weight(1f))

                // Status Badge (Clean horizontal layout)
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(
                            when (box.status) {
                                "esteril" -> Color(0xFF14241B)
                                "en_proceso" -> Color(0xFF0F2D37)
                                "en_uso" -> Color(0xFF2C1E11)
                                else -> Color(0xFF2D1616)
                            }
                        )
                        .padding(horizontal = 8.dp, vertical = 4.dp)
                ) {
                    Text(
                        text = when (box.status) {
                            "esteril" -> "Estéril"
                            "en_proceso" -> "En Proceso"
                            "en_uso" -> "En Pabellón"
                            else -> "Revisión"
                        },
                        color = when (box.status) {
                            "esteril" -> Color(0xFF81C784)
                            "en_proceso" -> Color(0xFF38BDF8)
                            "en_uso" -> Color(0xFFFBBF24)
                            else -> RedUrgency
                        },
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }

            Spacer(modifier = Modifier.height(6.dp))

            // Fila inferior: [Ubicación actual]
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(
                    imageVector = Icons.Default.LocationOn,
                    contentDescription = "Ubicación",
                    tint = ActiveGlowingCyan,
                    modifier = Modifier.size(13.dp)
                )
                Spacer(modifier = Modifier.width(4.dp))
                Text(
                    text = box.currentLocation,
                    color = SleekTextMuted,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Medium
                )
            }

            if (isUrgent) {
                Spacer(modifier = Modifier.height(6.dp))
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Color(0xFF2D1616), RoundedCornerShape(6.dp))
                        .border(1.dp, RedUrgency.copy(alpha = 0.3f), RoundedCornerShape(6.dp))
                        .padding(horizontal = 8.dp, vertical = 4.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.Warning,
                        contentDescription = "Alerta",
                        tint = RedUrgency,
                        modifier = Modifier.size(12.dp)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = "REPROCESO URGENTE REQUERIDO",
                        color = Color(0xFFFCA5A5),
                        fontSize = 9.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalAnimationApi::class)
@Composable
fun TraceabilityScreen(
    boxes: List<SurgicalBox>,
    scannedBoxId: String?,
    traceMessage: String?,
    viewModel: BoxViewModel
) {
    val context = LocalContext.current
    var hasCameraPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.CAMERA
            ) == PackageManager.PERMISSION_GRANTED
        )
    }

    val launcher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
        onResult = { granted ->
            hasCameraPermission = granted
        }
    )

    // Ensure state displays correctly
    val selectedBox = boxes.find { it.id == scannedBoxId }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 20.dp)
    ) {
        item {
            Spacer(modifier = Modifier.height(24.dp))
            Text(
                text = "Trazabilidad QR",
                fontSize = 24.sp,
                fontWeight = FontWeight.Bold,
                color = SleekTextDark
            )
            Text(
                text = "Escanee un código QR o simule lectura en el emulador",
                fontSize = 13.sp,
                color = SleekTextMuted
            )
            Spacer(modifier = Modifier.height(16.dp))
        }

        // Camera reader viewport / Scanner frame
        if (scannedBoxId == null) {
            item {
                Card(
                    colors = CardDefaults.cardColors(containerColor = GlassCardBg),
                    shape = RoundedCornerShape(24.dp),
                    border = BorderStroke(1.dp, GlassBorder),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(300.dp)
                ) {
                    Box(modifier = Modifier.fillMaxSize()) {
                        if (hasCameraPermission) {
                            CameraPreview(
                                modifier = Modifier.fillMaxSize(),
                                onQrScanned = { qrText ->
                                    viewModel.setScannedBoxId(qrText)
                                }
                            )
                        } else {
                            // Permission Request UI / fallback gradient frame
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .background(
                                        Brush.radialGradient(
                                            colors = listOf(ThemeCream, DeepIndigoBg)
                                        )
                                    ),
                                contentAlignment = Alignment.Center
                            ) {
                                Column(
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    modifier = Modifier.padding(24.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Default.CameraAlt,
                                        contentDescription = "Camera",
                                        tint = ActiveGlowingCyan,
                                        modifier = Modifier.size(48.dp)
                                    )
                                    Spacer(modifier = Modifier.height(12.dp))
                                    Text(
                                        text = "Acceso a Cámara Desactivado",
                                        color = SleekTextDark,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 15.sp
                                    )
                                    Text(
                                        text = "Habilite los permisos de cámara para escanear códigos QR en su dispositivo físico",
                                        color = SleekTextMuted,
                                        fontSize = 12.sp,
                                        textAlign = TextAlign.Center,
                                        modifier = Modifier.padding(vertical = 4.dp)
                                    )
                                    Button(
                                        onClick = { launcher.launch(Manifest.permission.CAMERA) },
                                        colors = ButtonDefaults.buttonColors(containerColor = ActiveGlowingCyan, contentColor = Color.White),
                                        shape = RoundedCornerShape(10.dp),
                                        modifier = Modifier.padding(top = 10.dp)
                                    ) {
                                        Text("Activar Cámara", fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }

                        // Transparent neon bracket overlays
                        ScannerViewFinderOverlay()
                    }
                }
            }

            // QUICK ACCESS SELECTOR: Since a physical camera scan requires a physical printed code on an actual physical box,
            // we provide an incredibly native integrated manual selector list to directly choose and register any surgical box:
            item {
                Spacer(modifier = Modifier.height(16.dp))
                Card(
                    colors = CardDefaults.cardColors(containerColor = GlassCardBg),
                    border = BorderStroke(1.dp, GlassBorder),
                    shape = RoundedCornerShape(20.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Default.QrCode,
                                contentDescription = "QR Code Tracer",
                                tint = ActiveGlowingCyan,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = "Buscador Rápido de Códigos QR",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold,
                                color = SleekTextDark
                            )
                        }
                        Text(
                            text = "Seleccione cualquier instrumental de la lista para registrar la lectura de su código QR o código de barras directamente:",
                            fontSize = 12.sp,
                            color = SleekTextMuted,
                            modifier = Modifier.padding(vertical = 6.dp)
                        )

                        // Scrollable grid selection of boxes
                        Column(
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(220.dp)
                                .verticalScroll(rememberScrollState())
                        ) {
                            boxes.forEach { box ->
                                Card(
                                    colors = CardDefaults.cardColors(containerColor = DeepPurpleDark),
                                    border = BorderStroke(1.dp, GlassBorder),
                                    shape = RoundedCornerShape(10.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            viewModel.setScannedBoxId(box.id)
                                        }
                                ) {
                                    Row(
                                        modifier = Modifier.padding(10.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Column {
                                            Text(
                                                text = box.id,
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = ActiveGlowingCyan
                                            )
                                            Text(
                                                text = box.name,
                                                fontSize = 13.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = SleekTextDark
                                            )
                                        }
                                        Icon(
                                            imageVector = Icons.Default.QrCode,
                                            contentDescription = "Fake QR code scan",
                                            tint = SleekTextMuted,
                                            modifier = Modifier.size(24.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        } else {
            // SCANNED BOX DISPLAY : Name, Current Location, Next Location & Urgency overrides
            item {
                selectedBox?.let { box ->
                    ScannedBoxTraceControlPanel(
                        box = box,
                        onCancel = { viewModel.setScannedBoxId(null) },
                        onRegisterMove = { targetLoc, isUrgent ->
                            viewModel.moveSurgicalBox(box.id, targetLoc, isUrgent)
                        }
                    )
                }
            }

            if (traceMessage != null) {
                item {
                    Spacer(modifier = Modifier.height(16.dp))
                    Card(
                        colors = CardDefaults.cardColors(
                            containerColor = if (traceMessage.contains("Error")) Color(0xFF2D1616) else Color(0xFF14241B)
                        ),
                        border = BorderStroke(1.dp, if (traceMessage.contains("Error")) Color(0xFFEF4444) else Color(0xFF10B981)),
                        shape = RoundedCornerShape(16.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.padding(16.dp)
                        ) {
                            Text(
                                text = traceMessage,
                                color = if (traceMessage.contains("Error")) Color(0xFFFCA5A5) else Color(0xFF81C784),
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.weight(1f)
                            )
                            IconButton(onClick = { viewModel.clearMessage() }) {
                                Icon(Icons.Default.Close, contentDescription = "Close", tint = SleekTextMuted)
                            }
                        }
                    }
                }
            }
        }

        item {
            Spacer(modifier = Modifier.height(50.dp))
        }
    }
}

@Composable
fun ScannedBoxTraceControlPanel(
    box: SurgicalBox,
    onCancel: () -> Unit,
    onRegisterMove: (String, Boolean) -> Unit
) {
    var selectedTargetLocation by remember { mutableStateOf(LOCATIONS.first { it != box.currentLocation }) }
    var correspondsToUrgentReprocess by remember { mutableStateOf(box.isUrgentReprocess == true) }
    var expandedDropdown by remember { mutableStateOf(false) }

    Card(
        colors = CardDefaults.cardColors(containerColor = GlassCardBg),
        shape = RoundedCornerShape(24.dp),
        border = BorderStroke(1.dp, GlassBorder),
        modifier = Modifier
            .fillMaxWidth()
            .testTag("scanned_box_control_panel")
    ) {
        Column(modifier = Modifier.padding(20.dp)) {
            Row(
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = "LECTURA EXITOSA QR",
                    color = ActiveGlowingCyan,
                    fontWeight = FontWeight.Bold,
                    fontSize = 12.sp,
                    letterSpacing = 1.2.sp
                )
                IconButton(onClick = onCancel) {
                    Icon(Icons.Default.Close, contentDescription = "Volver", tint = SleekTextMuted)
                }
            }

            Spacer(modifier = Modifier.height(8.dp))

            // Box details
            Text(
                text = box.name,
                color = SleekTextDark,
                fontWeight = FontWeight.Bold,
                fontSize = 20.sp
            )
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = "ID: ${box.id}",
                    color = SleekTextMuted,
                    fontSize = 13.sp,
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.Bold
                )
                Spacer(modifier = Modifier.width(10.dp))
                Text(
                    text = "Especialidad: ${box.specialty}",
                    color = SleekTextMuted,
                    fontSize = 13.sp
                )
            }

            var showQrEmbed by remember { mutableStateOf(false) }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { showQrEmbed = !showQrEmbed }
                    .padding(vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    imageVector = if (showQrEmbed) Icons.Default.VisibilityOff else Icons.Default.QrCode,
                    contentDescription = "Ver QR",
                    tint = ActiveGlowingCyan,
                    modifier = Modifier.size(16.dp)
                )
                Spacer(modifier = Modifier.width(8.dp))
                Text(
                    text = if (showQrEmbed) "Ocultar Código QR" else "Mostrar Código QR de esta Caja",
                    color = ActiveGlowingCyan,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold
                )
            }

            AnimatedVisibility(
                visible = showQrEmbed,
                enter = expandVertically() + fadeIn(),
                exit = shrinkVertically() + fadeOut()
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 12.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    val qrBitmap = remember(box.id) { generateQRCodeBitmap(box.id, 300) }
                    Box(
                        modifier = Modifier
                            .size(140.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(Color.White)
                            .padding(8.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        if (qrBitmap != null) {
                            Image(
                                bitmap = qrBitmap.asImageBitmap(),
                                contentDescription = "QR Code ${box.id}",
                                modifier = Modifier.fillMaxSize()
                            )
                        } else {
                            CircularProgressIndicator(color = ActiveGlowingCyan, modifier = Modifier.size(24.dp))
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(16.dp))
            HorizontalDivider(color = GlassBorder)
            Spacer(modifier = Modifier.height(16.dp))

            // Current Location panel (static indicator)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(DeepPurpleDark, RoundedCornerShape(12.dp))
                    .padding(12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    imageVector = Icons.Default.Storefront,
                    contentDescription = "Current location icon",
                    tint = ActiveGlowingCyan,
                    modifier = Modifier.size(24.dp)
                )
                Spacer(modifier = Modifier.width(12.dp))
                Column {
                    Text(
                        text = "Ubicación Actual:",
                        color = SleekTextMuted,
                        fontSize = 11.sp
                    )
                    Text(
                        text = box.currentLocation,
                        color = SleekTextDark,
                        fontWeight = FontWeight.Bold,
                        fontSize = 15.sp
                    )
                }
            }

            Spacer(modifier = Modifier.height(16.dp))

            // Target Location selector (Ubicación a la que se va a mover)
            Text(
                text = "Ubicación a la que se va a mover:",
                color = SleekTextDark,
                fontWeight = FontWeight.Bold,
                fontSize = 14.sp
            )
            Spacer(modifier = Modifier.height(6.dp))

            Box(modifier = Modifier.fillMaxWidth()) {
                Surface(
                    color = DeepIndigoBg,
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, GlassBorder),
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { expandedDropdown = true }
                        .testTag("target_location_dropdown_trigger")
                ) {
                    Row(
                        modifier = Modifier.padding(16.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = selectedTargetLocation,
                            color = SleekTextDark,
                            fontWeight = FontWeight.Bold,
                            fontSize = 14.sp
                        )
                        Icon(
                            imageVector = Icons.Default.ArrowDropDown,
                            contentDescription = "Dropdown arrows",
                            tint = SleekTextMuted
                        )
                    }
                }

                DropdownMenu(
                    expanded = expandedDropdown,
                    onDismissRequest = { expandedDropdown = false },
                    modifier = Modifier
                        .fillMaxWidth(0.8f)
                        .background(DeepIndigoBg)
                        .border(1.dp, GlassBorder)
                ) {
                    LOCATIONS.forEach { loc ->
                        DropdownMenuItem(
                            text = { Text(loc, color = SleekTextDark, fontWeight = FontWeight.Bold) },
                            onClick = {
                                selectedTargetLocation = loc
                                expandedDropdown = false
                            }
                        )
                    }
                }
            }

            // CRUCIAL EXPLICIT REQUIREMENT DIALOG / OVERLAY OVER RECEPCION:
            // "en el caso de que se eliga la ubicacion 'recepcion de material' que se habra una pestaña y qe diga si corresponde a reproceso urgente si o no"
            AnimatedVisibility(
                visible = selectedTargetLocation == "Recepción de material",
                enter = expandVertically() + fadeIn(),
                exit = shrinkVertically() + fadeOut()
            ) {
                Column(
                    modifier = Modifier
                        .padding(top = 16.dp)
                        .fillMaxWidth()
                        .background(Color(0xFF2D1616), RoundedCornerShape(16.dp))
                        .border(1.dp, RedUrgency.copy(alpha = 0.35f), RoundedCornerShape(16.dp))
                        .padding(16.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            imageVector = Icons.Default.Warning,
                            contentDescription = "Alert logo",
                            tint = RedUrgency,
                            modifier = Modifier.size(24.dp)
                        )
                        Spacer(modifier = Modifier.width(10.dp))
                        Text(
                            text = "Control de Prioridades",
                            color = Color(0xFFFCA5A5),
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.sp
                        )
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(
                        text = "¿Corresponde a reproceso urgente?",
                        color = SleekTextDark,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                    Spacer(modifier = Modifier.height(12.dp))

                    Row(
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        // SI Urgent Button
                        Button(
                            onClick = { correspondsToUrgentReprocess = true },
                            colors = ButtonDefaults.buttonColors(
                                containerColor = if (correspondsToUrgentReprocess) RedUrgency else DeepIndigoBg,
                                contentColor = if (correspondsToUrgentReprocess) Color.White else SleekTextMuted
                            ),
                            border = BorderStroke(1.dp, if (correspondsToUrgentReprocess) RedUrgency else GlassBorder),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.weight(1f).testTag("urgency_yes_btn")
                        ) {
                            Text("SÍ - Urgente", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        }

                        // NO Normal Button
                        Button(
                            onClick = { correspondsToUrgentReprocess = false },
                            colors = ButtonDefaults.buttonColors(
                                containerColor = if (!correspondsToUrgentReprocess) ActiveGlowingCyan else DeepIndigoBg,
                                contentColor = if (!correspondsToUrgentReprocess) Color.White else SleekTextMuted
                            ),
                            border = BorderStroke(1.dp, if (!correspondsToUrgentReprocess) ActiveGlowingCyan else GlassBorder),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.weight(1f).testTag("urgency_no_btn")
                        ) {
                            Text("NO - Normal", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        }
                    }
                }
            }

            // DETENIDA / FUERA DE SERVICIO EXPLICIT REQUIREMENT BANNER/RECUADRO:
            AnimatedVisibility(
                visible = selectedTargetLocation == "Detenida/Fuera de servicio",
                enter = expandVertically() + fadeIn(),
                exit = shrinkVertically() + fadeOut()
            ) {
                Column(
                    modifier = Modifier
                        .padding(top = 16.dp)
                        .fillMaxWidth()
                        .background(Color(0xFF2C1E11), RoundedCornerShape(16.dp))
                        .border(1.dp, Color(0xFFD97706).copy(alpha = 0.4f), RoundedCornerShape(16.dp))
                        .padding(16.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            imageVector = Icons.Default.Warning,
                            contentDescription = "Alerta Fuera de Servicio",
                            tint = Color(0xFFFBBF24),
                            modifier = Modifier.size(24.dp)
                        )
                        Spacer(modifier = Modifier.width(10.dp))
                        Text(
                            text = "Control Operacional: Fuera de Servicio",
                            color = Color(0xFFFDE047),
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.sp
                        )
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(
                        text = "ATENCIÓN: Al mover esta caja a 'Detenida/Fuera de servicio', el sistema la marcará inactiva y no operacional. Se generará una alerta de mantenimiento hasta que sea reubicada en un área de reprocesamiento o esterilización.",
                        color = Color(0xFFFEF08A),
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }

            Spacer(modifier = Modifier.height(24.dp))

            // Confirm Movement Button
            Button(
                onClick = {
                    onRegisterMove(selectedTargetLocation, correspondsToUrgentReprocess)
                },
                colors = ButtonDefaults.buttonColors(
                    containerColor = ActiveGlowingCyan,
                    contentColor = Color.White
                ),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp)
                    .testTag("confirm_register_move_button")
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.Center
                ) {
                    Icon(Icons.Default.Check, contentDescription = "Confirm", tint = Color.White)
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = "REGISTRAR MOVIMIENTO",
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 14.sp
                    )
                }
            }
        }
    }
}

@Composable
fun ScannerViewFinderOverlay() {
    Canvas(modifier = Modifier.fillMaxSize()) {
        val width = size.width
        val height = size.height

        // Dim background slightly except for center box
        val boxWidth = 220.dp.toPx()
        val boxHeight = 220.dp.toPx()
        val left = (width - boxWidth) / 2f
        val top = (height - boxHeight) / 2f

        // Draw glowing scanner brackets
        val cornerGlow = ActiveGlowingCyan
        val strokeW = 4.dp.toPx()
        val len = 24.dp.toPx()

        // Top Left
        drawLine(cornerGlow, androidx.compose.ui.geometry.Offset(left, top), androidx.compose.ui.geometry.Offset(left + len, top), strokeWidth = strokeW)
        drawLine(cornerGlow, androidx.compose.ui.geometry.Offset(left, top), androidx.compose.ui.geometry.Offset(left, top + len), strokeWidth = strokeW)

        // Top Right
        drawLine(cornerGlow, androidx.compose.ui.geometry.Offset(left + boxWidth, top), androidx.compose.ui.geometry.Offset(left + boxWidth - len, top), strokeWidth = strokeW)
        drawLine(cornerGlow, androidx.compose.ui.geometry.Offset(left + boxWidth, top), androidx.compose.ui.geometry.Offset(left + boxWidth, top + len), strokeWidth = strokeW)

        // Bottom Left
        drawLine(cornerGlow, androidx.compose.ui.geometry.Offset(left, top + boxHeight), androidx.compose.ui.geometry.Offset(left + len, top + boxHeight), strokeWidth = strokeW)
        drawLine(cornerGlow, androidx.compose.ui.geometry.Offset(left, top + boxHeight), androidx.compose.ui.geometry.Offset(left, top + boxHeight - len), strokeWidth = strokeW)

        // Bottom Right
        drawLine(cornerGlow, androidx.compose.ui.geometry.Offset(left + boxWidth, top + boxHeight), androidx.compose.ui.geometry.Offset(left + boxWidth - len, top + boxHeight), strokeWidth = strokeW)
        drawLine(cornerGlow, androidx.compose.ui.geometry.Offset(left + boxWidth, top + boxHeight), androidx.compose.ui.geometry.Offset(left + boxWidth, top + boxHeight - len), strokeWidth = strokeW)

        // Draw elegant scanning horizontal laser line
        val t = (System.currentTimeMillis() % 2000) / 2000f
        val laserY = top + (boxHeight * t)
        drawLine(
            color = ActiveGlowingCyan.copy(alpha = 0.8f),
            start = androidx.compose.ui.geometry.Offset(left + 2.dp.toPx(), laserY),
            end = androidx.compose.ui.geometry.Offset(left + boxWidth - 2.dp.toPx(), laserY),
            strokeWidth = 2.dp.toPx()
        )
    }
}

fun generateQRCodeBitmap(content: String, size: Int = 512): Bitmap? {
    return try {
        val writer = QRCodeWriter()
        val bitMatrix = writer.encode(content, BarcodeFormat.QR_CODE, size, size)
        val width = bitMatrix.width
        val height = bitMatrix.height
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        for (x in 0 until width) {
            for (y in 0 until height) {
                bitmap.setPixel(
                    x, y,
                    if (bitMatrix.get(x, y)) AndroidColor.BLACK else AndroidColor.WHITE
                )
            }
        }
        bitmap
    } catch (e: Exception) {
        e.printStackTrace()
        null
    }
}

class QrCodeAnalyzer(private val onQrCodeScanned: (String) -> Unit) : ImageAnalysis.Analyzer {
    private val reader = MultiFormatReader().apply {
        val hints = mapOf<DecodeHintType, Any>(
            DecodeHintType.POSSIBLE_FORMATS to listOf(BarcodeFormat.QR_CODE)
        )
        setHints(hints)
    }

    private var lastScannedTime = 0L

    override fun analyze(image: ImageProxy) {
        val currentTime = System.currentTimeMillis()
        if (currentTime - lastScannedTime < 1500) {
            image.close()
            return
        }

        try {
            val planes = image.planes
            if (planes.isNotEmpty()) {
                val buffer = planes[0].buffer
                val data = ByteArray(buffer.remaining())
                buffer.get(data)
                
                val source = PlanarYUVLuminanceSource(
                    data,
                    image.width,
                    image.height,
                    0,
                    0,
                    image.width,
                    image.height,
                    false
                )
                val binaryBitmap = BinaryBitmap(HybridBinarizer(source))
                val result = reader.decodeWithState(binaryBitmap)
                if (result != null && !result.text.isNullOrBlank()) {
                    lastScannedTime = currentTime
                    onQrCodeScanned(result.text)
                }
            }
        } catch (e: Exception) {
            // Decoding failed for current frame, normal behavior until barcode is detected
        } finally {
            image.close()
        }
    }
}

@Composable
fun CameraPreview(
    modifier: Modifier,
    onQrScanned: (String) -> Unit
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val cameraProviderFuture = remember { ProcessCameraProvider.getInstance(context) }

    AndroidView(
        factory = { ctx ->
            val previewView = PreviewView(ctx)
            val executor = ContextCompat.getMainExecutor(ctx)
            cameraProviderFuture.addListener({
                val cameraProvider = cameraProviderFuture.get()
                val preview = Preview.Builder().build().also {
                    it.setSurfaceProvider(previewView.surfaceProvider)
                }
                
                val imageAnalysis = ImageAnalysis.Builder()
                    .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                    .build()
                    .also {
                        it.setAnalyzer(executor, QrCodeAnalyzer { qrText ->
                            onQrScanned(qrText)
                        })
                    }

                val cameraSelector = CameraSelector.DEFAULT_BACK_CAMERA
                try {
                    cameraProvider.unbindAll()
                    cameraProvider.bindToLifecycle(
                        lifecycleOwner,
                        cameraSelector,
                        preview,
                        imageAnalysis
                    )
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }, executor)
            previewView
        },
        modifier = modifier
    )
}

@Composable
fun PavilionScreen(
    boxes: List<SurgicalBox>,
    viewModel: BoxViewModel
) {
    val selectedLocationFilter by viewModel.selectedLocationFilter.collectAsState()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 20.dp)
    ) {
        Spacer(modifier = Modifier.height(24.dp))
        Text(
            text = "Estatus de Quirófanos",
            fontSize = 24.sp,
            fontWeight = FontWeight.Bold,
            color = SleekTextDark
        )
        Text(
            text = "Inventario de cajas distribuidas en Pabellón 1 al 8",
            fontSize = 13.sp,
            color = SleekTextMuted
        )

        Spacer(modifier = Modifier.height(16.dp))

        // Grid of operating rooms 1-8
        LazyVerticalGrid(
            columns = GridCells.Fixed(2),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.weight(1f)
        ) {
            items((1..8).toList()) { roomNum ->
                val roomName = "Pabellón $roomNum"
                val boxesInRoom = boxes.filter { it.currentLocation == roomName }
                val hasUrgent = boxesInRoom.any { it.isUrgentReprocess == true }

                Card(
                    colors = CardDefaults.cardColors(containerColor = GlassCardBg),
                    border = BorderStroke(
                        1.dp,
                        if (hasUrgent) RedUrgency else GlassBorder
                    ),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .clickable {
                            viewModel.setSelectedLocationFilter(roomName)
                            viewModel.selectTab("Inventario")
                        }
                        .fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Row(
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = "Sala $roomNum",
                                color = SleekTextDark,
                                fontWeight = FontWeight.Bold,
                                fontSize = 16.sp
                            )
                            Icon(
                                imageVector = Icons.Default.Circle,
                                contentDescription = "Active status",
                                tint = if (boxesInRoom.isNotEmpty()) ActiveGlowingCyan else SleekTextMuted.copy(alpha = 0.3f),
                                modifier = Modifier.size(12.dp)
                            )
                        }
                        Spacer(modifier = Modifier.height(12.dp))
                        Text(
                            text = "${boxesInRoom.size} Cajas",
                            fontSize = 22.sp,
                            fontWeight = FontWeight.Black,
                            color = if (boxesInRoom.isNotEmpty()) SleekTextDark else SleekTextMuted
                        )
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = if (boxesInRoom.isEmpty()) "Libre" else "En cirugía",
                            fontSize = 12.sp,
                            color = if (boxesInRoom.isNotEmpty()) ActiveGlowingCyan else SleekTextMuted,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }
        Spacer(modifier = Modifier.height(16.dp))
    }
}

@Composable
fun ProfileScreen(
    boxes: List<SurgicalBox>,
    logs: List<MovementLog>,
    currentUser: UserAccount?,
    allUsers: List<UserAccount>,
    viewModel: BoxViewModel
) {
    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 20.dp)
    ) {
        item {
            Spacer(modifier = Modifier.height(24.dp))
            Text(
                text = "Mi Perfil Operador",
                fontSize = 24.sp,
                fontWeight = FontWeight.Bold,
                color = SleekTextDark
            )
            Text(
                text = "Información del personal y logs de auditoría",
                fontSize = 13.sp,
                color = SleekTextMuted
            )
            Spacer(modifier = Modifier.height(16.dp))
        }

        // Active Operator Profile ID Card
        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = GlassCardBg),
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, GlassBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        // User avatar from initials
                        val initials = remember(currentUser) {
                            val name = currentUser?.name ?: "Luis Aliaga"
                            val parts = name.split(" ").filter { it.isNotBlank() }
                            if (parts.size >= 2) {
                                (parts[0].take(1) + parts[1].take(1)).uppercase()
                            } else {
                                name.take(2).uppercase()
                            }
                        }

                        Box(
                            modifier = Modifier
                                .size(56.dp)
                                .clip(CircleShape)
                                .background(ActiveGlowingCyan.copy(alpha = 0.15f))
                                .border(1.5.dp, ActiveGlowingCyan, CircleShape),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = initials,
                                color = ActiveGlowingCyan,
                                fontSize = 20.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                        Spacer(modifier = Modifier.width(16.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = currentUser?.name ?: "Invitado",
                                color = SleekTextDark,
                                fontWeight = FontWeight.Bold,
                                fontSize = 18.sp
                            )
                            Text(
                                text = currentUser?.email ?: "",
                                color = SleekTextMuted,
                                fontSize = 13.sp
                            )
                            Text(
                                text = currentUser?.role ?: "Operador",
                                color = ActiveGlowingCyan,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(16.dp))

                    // Log out / Sign out action
                    Button(
                        onClick = { viewModel.logout() },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = Color(0xFF2D1616),
                            contentColor = RedUrgency
                        ),
                        border = BorderStroke(1.dp, RedUrgency.copy(alpha = 0.35f)),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth().height(42.dp).testTag("profile_logout_btn")
                    ) {
                        Row(
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Default.ExitToApp, contentDescription = "Log out icon", modifier = Modifier.size(18.dp))
                            Spacer(modifier = Modifier.width(8.dp))
                            Text("CERRAR SESIÓN DE OPERADOR", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        // Expanded Control Panel: Supabase Approvals Management (Control & Access)
        // Visible only to supervisor Luis Aliaga
        if (currentUser?.email == "luisaliaga2e@gmail.com") {
            item {
                Spacer(modifier = Modifier.height(24.dp))
                Text(
                    text = "Control de Accesos y Usuarios (Supabase)",
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                    color = SleekTextDark
                )
                Text(
                    text = "Gestione y apruebe las cuentas registradas directamente en la base de datos central de Supabase.",
                    fontSize = 12.sp,
                    color = SleekTextMuted
                )
                Spacer(modifier = Modifier.height(8.dp))
            }

            val pendingUsers = allUsers.filter { it.status == "PENDIENTE" }
            if (pendingUsers.isEmpty()) {
                item {
                    Card(
                        colors = CardDefaults.cardColors(containerColor = GlassCardBg),
                        border = BorderStroke(1.dp, GlassBorder),
                        shape = RoundedCornerShape(16.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(16.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                imageVector = Icons.Default.CheckCircle,
                                contentDescription = "Active user check icon",
                                tint = Color(0xFF10B981),
                                modifier = Modifier.size(24.dp)
                            )
                            Spacer(modifier = Modifier.width(10.dp))
                            Column {
                                Text(
                                    text = "Sin cuentas pendientes de aprobación",
                                    color = Color(0xFF81C784),
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    text = "Todos los operadores y administradores están activos.",
                                    color = Color(0xFF81C784).copy(alpha = 0.7f),
                                    fontSize = 11.sp
                                )
                            }
                        }
                    }
                }
            } else {
                items(pendingUsers) { pUser ->
                    Card(
                        colors = CardDefaults.cardColors(containerColor = GlassCardBg),
                        border = BorderStroke(1.dp, GlassBorder),
                        shape = RoundedCornerShape(16.dp),
                        modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp).testTag("pending_approval_user_item")
                    ) {
                        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(pUser.name, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = SleekTextDark)
                                    Text(pUser.email, fontSize = 11.sp, fontFamily = FontFamily.Monospace, color = SleekTextMuted)
                                    Text(pUser.role, fontSize = 11.sp, color = ActiveGlowingCyan, fontWeight = FontWeight.Bold)
                                }
                                Card(
                                    colors = CardDefaults.cardColors(containerColor = Color(0xFF2C1E11)),
                                    shape = RoundedCornerShape(6.dp)
                                ) {
                                    Text(
                                        text = "Pendiente Supabase",
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color(0xFFFBBF24),
                                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                    )
                                }
                            }

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                // APPROVE button
                                Button(
                                    onClick = { viewModel.approveUser(pUser.email) },
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = Color(0xFF14241B),
                                        contentColor = Color(0xFF10B981)
                                    ),
                                    border = BorderStroke(1.dp, Color(0xFF10B981).copy(alpha = 0.35f)),
                                    shape = RoundedCornerShape(10.dp),
                                    modifier = Modifier.weight(1f).height(38.dp)
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Icon(Icons.Default.Check, contentDescription = "Approve icon", modifier = Modifier.size(16.dp))
                                        Spacer(modifier = Modifier.width(4.dp))
                                        Text("APROBAR", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                    }
                                }

                                // REJECT / DENY / QUIET Button
                                OutlinedButton(
                                    onClick = { viewModel.rejectUser(pUser.email) },
                                    colors = ButtonDefaults.outlinedButtonColors(contentColor = RedUrgency),
                                    border = BorderStroke(1.dp, RedUrgency.copy(alpha = 0.35f)),
                                    shape = RoundedCornerShape(10.dp),
                                    modifier = Modifier.weight(1f).height(38.dp)
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Icon(Icons.Default.Close, contentDescription = "Deny icon", modifier = Modifier.size(16.dp))
                                        Spacer(modifier = Modifier.width(4.dp))
                                        Text("QUITAR", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        item {
            Spacer(modifier = Modifier.height(20.dp))
            Text(
                text = "Centro de Trabajo",
                fontWeight = FontWeight.Bold,
                fontSize = 16.sp,
                color = SleekTextDark
            )
            Spacer(modifier = Modifier.height(8.dp))
        }

        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = GlassCardBg),
                shape = RoundedCornerShape(16.dp),
                border = BorderStroke(1.dp, GlassBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Institución:", fontSize = 13.sp, color = SleekTextMuted)
                        Text("Red Salud Temuco", fontSize = 13.sp, color = SleekTextDark, fontWeight = FontWeight.Bold)
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("ID del Centro:", fontSize = 13.sp, color = SleekTextMuted)
                        Text("RED_SALUD_TEMUCO", fontSize = 13.sp, color = SleekTextDark, fontFamily = FontFamily.Monospace)
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Cajas Estériles:", fontSize = 13.sp, color = SleekTextMuted)
                        Text("${boxes.count { it.status == "esteril" }}", fontSize = 13.sp, color = Color(0xFF10B981), fontWeight = FontWeight.Bold)
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("En proceso autoclave:", fontSize = 13.sp, color = SleekTextMuted)
                        Text("${boxes.count { it.currentLocation == "En proceso" }}", fontSize = 13.sp, color = ActiveGlowingCyan, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        item {
            Spacer(modifier = Modifier.height(24.dp))
            Text(
                text = "LOGS DE AUDITORÍA (TRAZABILIDAD RECIENTE)",
                fontWeight = FontWeight.ExtraBold,
                fontSize = 12.sp,
                letterSpacing = 1.8.sp,
                color = SleekTextMuted,
                modifier = Modifier.padding(bottom = 8.dp)
            )
        }

        // List of trace audit logs
        if (logs.isEmpty()) {
            item {
                Text(
                    text = "No se registran movimientos en esta sesión.",
                    fontSize = 13.sp,
                    color = SleekTextMuted
                )
            }
        } else {
            items(logs) { log ->
                val sdf = remember { SimpleDateFormat("HH:mm:ss dd/MM", Locale.getDefault()) }
                val timeStr = sdf.format(Date(log.timestamp))

                Card(
                    colors = CardDefaults.cardColors(containerColor = DeepIndigoBg),
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, GlassBorder),
                    modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp).testTag("log_item")
                ) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        Row(
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Box(
                                    modifier = Modifier
                                        .size(8.dp)
                                        .clip(CircleShape)
                                        .background(if (log.isUrgentReprocess == true) RedUrgency else ActiveGlowingCyan)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(
                                    text = log.boxId,
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (log.isUrgentReprocess == true) RedUrgency else ActiveGlowingCyan
                                )
                            }
                            Text(
                                text = timeStr,
                                fontSize = 11.sp,
                                color = SleekTextMuted
                            )
                        }
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = log.boxName,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold,
                            color = SleekTextDark
                        )
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.padding(top = 2.dp)
                        ) {
                            Text(
                                text = log.fromLocation,
                                fontSize = 11.sp,
                                color = SleekTextMuted
                            )
                            Icon(
                                imageVector = Icons.Default.ArrowRight,
                                contentDescription = "Transition arrow",
                                tint = SleekTextMuted,
                                modifier = Modifier.size(16.dp)
                            )
                            Text(
                                text = log.toLocation,
                                fontSize = 11.sp,
                                color = SleekTextDark,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                        Text(
                            text = "Por: ${log.operatorName}",
                            fontSize = 10.sp,
                            color = SleekTextMuted,
                            modifier = Modifier.padding(top = 2.dp)
                        )
                    }
                }
            }
        }

        item {
            Spacer(modifier = Modifier.height(40.dp))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AuthScreen(viewModel: BoxViewModel) {
    var isLoginMode by remember { mutableStateOf(true) }
    
    // Form States
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    var selectedRole by remember { mutableStateOf("Enfermero(a)") }
    var passwordVisible by remember { mutableStateOf(false) }

    val authError by viewModel.authError.collectAsState()
    val authSuccessMessage by viewModel.authSuccessMessage.collectAsState()

    val rolesList = listOf(
        "Enfermero(a)",
        "Técnico",
        "Administrador"
    )
    var rolesDropdownExpanded by remember { mutableStateOf(false) }

    // Clear messages when switching modes
    LaunchedEffect(isLoginMode) {
        viewModel.clearAuthMessages()
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
            modifier = Modifier.fillMaxWidth().padding(vertical = 32.dp)
        ) {
            // Logo Icon & Animated Pulse circle
            Box(
                modifier = Modifier
                    .size(100.dp)
                    .clip(RoundedCornerShape(20.dp))
                    .background(DeepIndigoBg)
                    .border(1.5.dp, ActiveGlowingCyan.copy(alpha = 0.3f), RoundedCornerShape(20.dp)),
                contentAlignment = Alignment.Center
            ) {
                Image(
                    painter = painterResource(id = R.drawable.img_wimed_logo_1780971683154),
                    contentDescription = "WiMed Logo",
                    modifier = Modifier.size(85.dp)
                )
            }
            
            Spacer(modifier = Modifier.height(16.dp))

            Text(
                text = "WiMed",
                color = SleekTextDark,
                fontSize = 28.sp,
                fontWeight = FontWeight.Black,
                textAlign = TextAlign.Center
            )
            
            Text(
                text = "Trazabilidad de Instrumental Quirúrgico",
                color = SleekTextMuted,
                fontSize = 13.sp,
                textAlign = TextAlign.Center,
                modifier = Modifier.padding(top = 4.dp, bottom = 24.dp)
            )

            // Auth main card
            Card(
                colors = CardDefaults.cardColors(containerColor = GlassCardBg),
                shape = RoundedCornerShape(24.dp),
                border = BorderStroke(1.dp, GlassBorder),
                modifier = Modifier.fillMaxWidth().testTag("auth_card")
            ) {
                Column(
                    modifier = Modifier.padding(24.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    Text(
                        text = if (isLoginMode) "Iniciar Sesión" else "Crear Cuenta Nueva",
                        color = SleekTextDark,
                        fontSize = 20.sp,
                        fontWeight = FontWeight.Bold
                    )

                    if (!isLoginMode) {
                        // Register Name field
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text("Nombre Completo:", fontSize = 12.sp, color = SleekTextMuted, fontWeight = FontWeight.Bold)
                            OutlinedTextField(
                                value = name,
                                onValueChange = { name = it },
                                placeholder = { Text("Ej. Dra. María González", color = SleekTextMuted.copy(alpha = 0.6f)) },
                                singleLine = true,
                                shape = RoundedCornerShape(12.dp),
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = ActiveGlowingCyan,
                                    unfocusedBorderColor = GlassBorder,
                                    focusedTextColor = SleekTextDark,
                                    unfocusedTextColor = SleekTextDark
                                ),
                                modifier = Modifier.fillMaxWidth().testTag("auth_field_name")
                            )
                        }

                        // Register Role chooser drop-down
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text("Área / Rol en Pabellón:", fontSize = 12.sp, color = SleekTextMuted, fontWeight = FontWeight.Bold)
                            Box(modifier = Modifier.fillMaxWidth()) {
                                OutlinedTextField(
                                    value = selectedRole,
                                    onValueChange = {},
                                    readOnly = true,
                                    shape = RoundedCornerShape(12.dp),
                                    colors = OutlinedTextFieldDefaults.colors(
                                        focusedBorderColor = ActiveGlowingCyan,
                                        unfocusedBorderColor = GlassBorder,
                                        focusedTextColor = SleekTextDark,
                                        unfocusedTextColor = SleekTextDark
                                    ),
                                    trailingIcon = {
                                        IconButton(onClick = { rolesDropdownExpanded = true }) {
                                            Icon(
                                                imageVector = Icons.Default.ArrowDropDown,
                                                contentDescription = "Dropdown roles",
                                                tint = SleekTextMuted
                                            )
                                        }
                                    },
                                    modifier = Modifier.fillMaxWidth().testTag("auth_field_role_trigger")
                                        .clickable { rolesDropdownExpanded = true }
                                )
                                DropdownMenu(
                                    expanded = rolesDropdownExpanded,
                                    onDismissRequest = { rolesDropdownExpanded = false },
                                    modifier = Modifier.fillMaxWidth(0.75f).background(DeepIndigoBg).border(1.dp, GlassBorder)
                                ) {
                                    rolesList.forEach { role ->
                                        DropdownMenuItem(
                                            text = { Text(role, color = SleekTextDark, fontWeight = FontWeight.SemiBold) },
                                            onClick = {
                                                selectedRole = role
                                                rolesDropdownExpanded = false
                                            }
                                        )
                                    }
                                }
                            }
                        }
                    }

                    // Email Address input
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("Correo Electrónico:", fontSize = 12.sp, color = SleekTextMuted, fontWeight = FontWeight.Bold)
                        OutlinedTextField(
                            value = email,
                            onValueChange = { email = it },
                            placeholder = { Text("ejemplo@redsalud.cl", color = SleekTextMuted.copy(alpha = 0.6f)) },
                            singleLine = true,
                            shape = RoundedCornerShape(12.dp),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = ActiveGlowingCyan,
                                unfocusedBorderColor = GlassBorder,
                                focusedTextColor = SleekTextDark,
                                unfocusedTextColor = SleekTextDark
                            ),
                            modifier = Modifier.fillMaxWidth().testTag("auth_field_email")
                        )
                    }

                    // Password input with visibility toggle
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("Contraseña:", fontSize = 12.sp, color = SleekTextMuted, fontWeight = FontWeight.Bold)
                        OutlinedTextField(
                            value = password,
                            onValueChange = { password = it },
                            placeholder = { Text("••••••••", color = SleekTextMuted.copy(alpha = 0.6f)) },
                            singleLine = true,
                            shape = RoundedCornerShape(12.dp),
                            visualTransformation = if (passwordVisible) androidx.compose.ui.text.input.VisualTransformation.None else androidx.compose.ui.text.input.PasswordVisualTransformation(),
                            trailingIcon = {
                                val image = if (passwordVisible) Icons.Default.Visibility else Icons.Default.VisibilityOff
                                val description = if (passwordVisible) "Ocultar contraseña" else "Mostrar contraseña"
                                IconButton(onClick = { passwordVisible = !passwordVisible }) {
                                    Icon(imageVector = image, contentDescription = description, tint = SleekTextMuted)
                                }
                            },
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = ActiveGlowingCyan,
                                unfocusedBorderColor = GlassBorder,
                                focusedTextColor = SleekTextDark,
                                unfocusedTextColor = SleekTextDark
                            ),
                            modifier = Modifier.fillMaxWidth().testTag("auth_field_password")
                        )
                    }

                    // Display errors if any
                    if (authError != null) {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = Color(0xFF2D1616)),
                            border = BorderStroke(1.dp, RedUrgency.copy(alpha = 0.35f)),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(Icons.Default.Error, contentDescription = "Error", tint = RedUrgency, modifier = Modifier.size(20.dp))
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(
                                    text = authError ?: "",
                                    color = Color(0xFFFCA5A5),
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }
                    }

                    // Display success notifications
                    if (authSuccessMessage != null) {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = Color(0xFF14241B)),
                            border = BorderStroke(1.dp, Color(0xFF10B981).copy(alpha = 0.35f)),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Icons.Default.HourglassEmpty, contentDescription = "Success", tint = Color(0xFF10B981), modifier = Modifier.size(20.dp))
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(
                                        text = "Solicitud Enviada Correctamente",
                                        color = Color(0xFF81C784),
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                                Text(
                                    text = authSuccessMessage ?: "",
                                    color = Color(0xFF81C784).copy(alpha = 0.8f),
                                    fontSize = 12.sp
                                )
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(4.dp))

                    // Primary submit button
                    Button(
                        onClick = {
                            if (isLoginMode) {
                                viewModel.login(email, password, onNavigate = {
                                    // Logged in!
                                })
                            } else {
                                viewModel.register(name, email, selectedRole, password)
                            }
                        },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = ActiveGlowingCyan,
                            contentColor = Color.White
                        ),
                        shape = RoundedCornerShape(16.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(52.dp)
                            .testTag("auth_submit_btn")
                    ) {
                        Text(
                            text = if (isLoginMode) "ACCEDER AL SISTEMA" else "SOLICITAR CREACIÓN DE CUENTA",
                            fontWeight = FontWeight.Bold,
                            fontSize = 14.sp,
                            letterSpacing = 1.1.sp
                        )
                    }

                    // Quick Mode Switch text
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = if (isLoginMode) "¿No tienes una cuenta aún?" else "¿Ya tienes una cuenta registrada?",
                            color = SleekTextMuted,
                            fontSize = 12.sp
                        )
                        TextButton(
                            onClick = { isLoginMode = !isLoginMode },
                            colors = ButtonDefaults.textButtonColors(contentColor = ActiveGlowingCyan),
                            modifier = Modifier.testTag("auth_toggle_mode_btn")
                        ) {
                            Text(
                                text = if (isLoginMode) "Regístrate aquí" else "Inicia sesión",
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp
                            )
                        }
                    }
                }
            }
        }
    }
}

// Utility string shortening
private fun nameToShortStr(text: String): String {
    return if (text.length > 15) text.take(15) + "..." else text
}
