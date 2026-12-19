package com.poran.storyai.data

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Delete
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "projects")
data class ProjectEntity(
    @PrimaryKey val id: String,
    val title: String,
    val genre: String,
    val primaryLanguage: String,
    val synopsis: String,
    val worldSetting: String,
    val createdAt: Long,
    val updatedAt: Long
)

@Entity(tableName = "characters")
data class CharacterEntity(
    @PrimaryKey val id: String,
    val projectId: String,
    val name: String,
    val altNames: String,
    val role: String,
    val powers: String,
    val personality: String,
    val background: String,
    val updatedAt: Long
)

@Entity(tableName = "pages")
data class PageEntity(
    @PrimaryKey val id: String,
    val projectId: String,
    val seasonTitle: String,
    val episodeTitle: String,
    val pageNumber: Int,
    val title: String,
    val content: String,
    val updatedAt: Long
)

@Entity(tableName = "translations")
data class TranslationEntity(
    @PrimaryKey val id: String,
    val pageId: String,
    val projectId: String,
    val language: String,
    val translatedContent: String,
    val updatedAt: Long
)

@Dao
interface StoryDao {
    @Query("SELECT * FROM projects ORDER BY updatedAt DESC")
    fun observeProjects(): Flow<List<ProjectEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertProject(project: ProjectEntity)

    @Delete
    suspend fun deleteProject(project: ProjectEntity)

    @Query("DELETE FROM projects WHERE id = :projectId")
    suspend fun deleteProjectById(projectId: String)

    @Query("DELETE FROM characters WHERE projectId = :projectId")
    suspend fun deleteCharactersByProject(projectId: String)

    @Query("DELETE FROM pages WHERE projectId = :projectId")
    suspend fun deletePagesByProject(projectId: String)

    @Query("DELETE FROM translations WHERE projectId = :projectId")
    suspend fun deleteTranslationsByProject(projectId: String)

    @Query("SELECT * FROM characters WHERE projectId = :projectId ORDER BY name ASC")
    fun observeCharacters(projectId: String): Flow<List<CharacterEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertCharacter(character: CharacterEntity)

    @Delete
    suspend fun deleteCharacter(character: CharacterEntity)

    @Query("SELECT * FROM pages WHERE projectId = :projectId ORDER BY seasonTitle ASC, episodeTitle ASC, pageNumber ASC")
    fun observePages(projectId: String): Flow<List<PageEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPage(page: PageEntity)

    @Delete
    suspend fun deletePage(page: PageEntity)

    @Query("SELECT * FROM translations WHERE pageId = :pageId")
    fun observeTranslations(pageId: String): Flow<List<TranslationEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertTranslation(translation: TranslationEntity)
}

@Database(
    entities = [
        ProjectEntity::class,
        CharacterEntity::class,
        PageEntity::class,
        TranslationEntity::class
    ],
    version = 1,
    exportSchema = false
)
abstract class StoryDatabase : RoomDatabase() {
    abstract fun storyDao(): StoryDao

    companion object {
        @Volatile
        private var INSTANCE: StoryDatabase? = null

        fun getInstance(context: Context): StoryDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    StoryDatabase::class.java,
                    "poran_story_ai.db"
                ).build().also { INSTANCE = it }
            }
        }
    }
}
