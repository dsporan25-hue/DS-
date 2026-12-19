package com.poran.storyai

import android.content.Intent
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Book
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.VolumeUp
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.poran.storyai.data.CharacterEntity
import com.poran.storyai.data.PageEntity
import com.poran.storyai.data.ProjectEntity
import com.poran.storyai.data.StoryDatabase
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.launch
import java.util.Locale
import java.util.UUID

private val Obsidian = Color(0xFF0A0A0B)
private val Charcoal = Color(0xFF121215)
private val Hairline = Color(0xFF26262D)
private val Crimson = Color(0xFFFF2D46)
private val SoftGreen = Color(0xFF22C55E)
private val Muted = Color(0xFF9CA3AF)

class MainActivity : ComponentActivity(), TextToSpeech.OnInitListener {
    private var tts: TextToSpeech? = null
    private var ttsReady = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        tts = TextToSpeech(this, this)
        val db = StoryDatabase.getInstance(applicationContext)

        setContent {
            MaterialTheme(
                colorScheme = darkColorScheme(
                    primary = Crimson,
                    background = Obsidian,
                    surface = Charcoal,
                    onBackground = Color.White,
                    onSurface = Color.White
                )
            ) {
                PoranStudioApp(
                    db = db,
                    onSpeak = { text, langCode -> speakOffline(text, langCode) },
                    onShare = { title, body -> shareText(title, body) }
                )
            }
        }
    }

    override fun onInit(status: Int) {
        ttsReady = status == TextToSpeech.SUCCESS
    }

    private fun speakOffline(text: String, langCode: String) {
        if (!ttsReady) {
            Toast.makeText(this, "TextToSpeech engine is initializing.", Toast.LENGTH_SHORT).show()
            return
        }
        val locale = Locale.forLanguageTag(langCode)
        val result = tts?.setLanguage(locale)
        if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
            Toast.makeText(
                this,
                "Voice pack for $langCode is not installed on this device.",
                Toast.LENGTH_LONG
            ).show()
            return
        }
        tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, UUID.randomUUID().toString())
    }

    private fun shareText(title: String, body: String) {
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, title)
            putExtra(Intent.EXTRA_TEXT, "$title\n\n$body")
        }
        startActivity(Intent.createChooser(intent, "Share Story"))
    }

    override fun onDestroy() {
        tts?.stop()
        tts?.shutdown()
        super.onDestroy()
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun PoranStudioApp(
    db: StoryDatabase,
    onSpeak: (String, String) -> Unit,
    onShare: (String, String) -> Unit
) {
    val dao = db.storyDao()
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val projects by dao.observeProjects().collectAsState(initial = emptyList())

    var selectedTab by remember { mutableIntStateOf(0) }
    var activeProjectId by remember { mutableStateOf("") }
    var activePageId by remember { mutableStateOf("") }

    // Purge legacy demo project if previously seeded; never auto-seed demo stories
    LaunchedEffect(projects) {
        if (projects.any { it.id == "proj_bilak_super" }) {
            dao.deleteTranslationsByProject("proj_bilak_super")
            dao.deletePagesByProject("proj_bilak_super")
            dao.deleteCharactersByProject("proj_bilak_super")
            dao.deleteProjectById("proj_bilak_super")
            if (activeProjectId == "proj_bilak_super") activeProjectId = ""
            if (activePageId.startsWith("page_bilak_")) activePageId = ""
        } else if (activeProjectId.isEmpty() && projects.isNotEmpty()) {
            activeProjectId = projects.first().id
        }
    }

    val activeProject = projects.firstOrNull { it.id == activeProjectId } ?: projects.firstOrNull()
    val pagesFlow = remember(activeProject?.id) {
        if (activeProject != null) dao.observePages(activeProject.id) else flowOf(emptyList())
    }
    val charactersFlow = remember(activeProject?.id) {
        if (activeProject != null) dao.observeCharacters(activeProject.id) else flowOf(emptyList())
    }
    val pages by pagesFlow.collectAsState(initial = emptyList())
    val characters by charactersFlow.collectAsState(initial = emptyList())

    val activePage = pages.firstOrNull { it.id == activePageId } ?: pages.firstOrNull()

    Scaffold(
        containerColor = Obsidian,
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Obsidian),
                title = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            text = "PORAN STORY ",
                            color = Color.White,
                            fontWeight = FontWeight.Bold,
                            fontSize = 18.sp
                        )
                        Text(
                            text = "AI",
                            color = Crimson,
                            fontWeight = FontWeight.Bold,
                            fontSize = 18.sp
                        )
                    }
                },
                actions = {
                    Text(
                        text = "Offline Ready",
                        color = SoftGreen,
                        fontSize = 11.sp,
                        modifier = Modifier.padding(end = 16.dp)
                    )
                }
            )
        },
        bottomBar = {
            NavigationBar(containerColor = Charcoal) {
                val items = listOf(
                    Triple(0, "Home", Icons.Default.Home),
                    Triple(1, "Stories", Icons.Default.Book),
                    Triple(2, "Write", Icons.Default.Edit),
                    Triple(3, "Cast", Icons.Default.Person)
                )
                items.forEach { (idx, label, icon) ->
                    NavigationBarItem(
                        selected = selectedTab == idx,
                        onClick = { selectedTab = idx },
                        icon = { Icon(icon, contentDescription = label) },
                        label = { Text(label, fontSize = 11.sp) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = Crimson,
                            selectedTextColor = Crimson,
                            unselectedIconColor = Muted,
                            unselectedTextColor = Muted,
                            indicatorColor = Color(0xFF1F1417)
                        )
                    )
                }
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 16.dp)
        ) {
            when (selectedTab) {
                0 -> {
                    Spacer(Modifier.height(12.dp))
                    Text("ACTIVE PROJECT", color = Crimson, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    Text(
                        text = activeProject?.title ?: "No Project",
                        color = Color.White,
                        fontSize = 28.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = activeProject?.synopsis ?: "Create a story to start writing.",
                        color = Muted,
                        fontSize = 14.sp
                    )
                    Spacer(Modifier.height(18.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        StatTile("Stories", projects.size.toString(), Modifier.weight(1f))
                        StatTile("Pages", pages.size.toString(), Modifier.weight(1f))
                        StatTile("Cast", characters.size.toString(), Modifier.weight(1f))
                    }
                    Spacer(Modifier.height(18.dp))
                    Button(
                        onClick = { selectedTab = 2 },
                        colors = ButtonDefaults.buttonColors(containerColor = Crimson),
                        modifier = Modifier.fillMaxWidth().height(48.dp)
                    ) {
                        Text("Continue Writing", fontWeight = FontWeight.Bold)
                    }
                    Spacer(Modifier.height(20.dp))
                    Text(
                        text = "Poran Studio · Developer: Md Saiful Islam Poran",
                        color = Muted,
                        fontSize = 12.sp
                    )
                }

                1 -> {
                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("My Stories", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Bold)
                        Button(
                            onClick = {
                                scope.launch {
                                    val now = System.currentTimeMillis()
                                    val pid = "proj_${UUID.randomUUID().toString().take(6)}"
                                    dao.upsertProject(
                                        ProjectEntity(
                                            id = pid,
                                            title = "New Story ${projects.size + 1}",
                                            genre = "Manga",
                                            primaryLanguage = "Bengali",
                                            synopsis = "",
                                            worldSetting = "",
                                            createdAt = now,
                                            updatedAt = now
                                        )
                                    )
                                    dao.upsertPage(
                                        PageEntity(
                                            id = "page_${UUID.randomUUID().toString().take(6)}",
                                            projectId = pid,
                                            seasonTitle = "Season 1",
                                            episodeTitle = "Episode 1",
                                            pageNumber = 1,
                                            title = "Page 1",
                                            content = "",
                                            updatedAt = now
                                        )
                                    )
                                    activeProjectId = pid
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = Crimson)
                        ) {
                            Icon(Icons.Default.Add, contentDescription = null)
                            Text(" New")
                        }
                    }
                    Spacer(Modifier.height(12.dp))
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        items(projects, key = { it.id }) { proj ->
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(Charcoal)
                                    .border(1.dp, if (proj.id == activeProject?.id) Crimson else Hairline, RoundedCornerShape(14.dp))
                                    .clickable {
                                        activeProjectId = proj.id
                                        selectedTab = 2
                                    }
                                    .padding(16.dp)
                            ) {
                                Text(proj.title, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                                Text("${proj.primaryLanguage} · ${proj.genre}", color = Muted, fontSize = 12.sp)
                            }
                        }
                    }
                }

                2 -> {
                    var draftTitle by remember(activePage?.id) { mutableStateOf(activePage?.title ?: "") }
                    var draftContent by remember(activePage?.id) { mutableStateOf(activePage?.content ?: "") }
                    val wordCount = draftContent.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }.size

                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "${activeProject?.title ?: "Story"} · Page ${activePage?.pageNumber ?: 1}",
                            color = Crimson,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Row {
                            IconButton(onClick = { onSpeak(draftContent, "bn-BD") }) {
                                Icon(Icons.Default.VolumeUp, contentDescription = "Read aloud", tint = Color.White)
                            }
                            IconButton(onClick = { onShare(draftTitle.ifBlank { activeProject?.title ?: "Story" }, draftContent) }) {
                                Icon(Icons.Default.Share, contentDescription = "Share page", tint = Color.White)
                            }
                        }
                    }
                    OutlinedTextField(
                        value = draftTitle,
                        onValueChange = { draftTitle = it },
                        label = { Text("Page Title") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = Crimson,
                            unfocusedBorderColor = Hairline,
                            focusedTextColor = Color.White,
                            unfocusedTextColor = Color.White
                        )
                    )
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(
                        value = draftContent,
                        onValueChange = { draftContent = it },
                        label = { Text("Write in Bengali or any language...") },
                        modifier = Modifier.fillMaxWidth().weight(1f),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = Crimson,
                            unfocusedBorderColor = Hairline,
                            focusedTextColor = Color.White,
                            unfocusedTextColor = Color.White
                        )
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("$wordCount words · ${draftContent.length} chars", color = Muted, fontSize = 12.sp)
                        Button(
                            onClick = {
                                if (activePage != null) {
                                    scope.launch {
                                        dao.upsertPage(
                                            activePage.copy(
                                                title = draftTitle,
                                                content = draftContent,
                                                updatedAt = System.currentTimeMillis()
                                            )
                                        )
                                        Toast.makeText(context, "Saved offline to Room DB", Toast.LENGTH_SHORT).show()
                                    }
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = Crimson)
                        ) {
                            Text("Save Page", fontWeight = FontWeight.Bold)
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                }

                3 -> {
                    Spacer(Modifier.height(8.dp))
                    Text("Characters", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(12.dp))
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        items(characters, key = { it.id }) { ch ->
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(Charcoal)
                                    .border(1.dp, Hairline, RoundedCornerShape(14.dp))
                                    .padding(14.dp)
                            ) {
                                Text(ch.name, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                                Text("${ch.role} · ${ch.altNames}", color = Crimson, fontSize = 12.sp)
                                if (ch.powers.isNotBlank()) {
                                    Spacer(Modifier.height(4.dp))
                                    Text("Powers: ${ch.powers}", color = Muted, fontSize = 12.sp)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun StatTile(label: String, value: String, modifier: Modifier = Modifier) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .background(Charcoal)
            .border(1.dp, Hairline, RoundedCornerShape(12.dp))
            .padding(14.dp)
    ) {
        Text(label, color = Muted, fontSize = 11.sp)
        Spacer(Modifier.height(4.dp))
        Text(value, color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Bold)
    }
}
