package com.poran.storyai

import android.app.Application
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Process
import java.io.File
import java.io.PrintWriter
import java.io.StringWriter
import kotlin.system.exitProcess

class PoranApp : Application() {
    companion object {
        private const val PREFS_NAME = "poran_crash_prefs"
        private const val KEY_LAST_TRACE = "last_crash_trace"
        private const val KEY_LAST_STAGE = "last_stage"
        private const val KEY_LAST_TIME = "last_crash_time"
        private const val CRASH_FILE_NAME = "last_crash.txt"

        @Volatile
        private var appContext: Context? = null

        @Volatile
        var currentStage: String = "boot"
            private set

        fun recordStage(context: Context?, stage: String) {
            currentStage = stage
            val ctx = context?.applicationContext ?: appContext ?: return
            try {
                ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                    .edit()
                    .putString(KEY_LAST_STAGE, stage)
                    .apply()
            } catch (_: Throwable) {
            }
        }

        fun getLastStage(context: Context): String {
            return try {
                context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                    .getString(KEY_LAST_STAGE, "unknown") ?: "unknown"
            } catch (_: Throwable) {
                "unknown"
            }
        }

        fun saveCrashTrace(context: Context, trace: String) {
            try {
                context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                    .edit()
                    .putString(KEY_LAST_TRACE, trace)
                    .putLong(KEY_LAST_TIME, System.currentTimeMillis())
                    .commit()
            } catch (_: Throwable) {
            }
            try {
                File(context.filesDir, CRASH_FILE_NAME).writeText(trace)
            } catch (_: Throwable) {
            }
        }

        fun readSavedCrashTrace(context: Context): String? {
            try {
                val fromPrefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                    .getString(KEY_LAST_TRACE, null)
                if (!fromPrefs.isNullOrBlank()) return fromPrefs
            } catch (_: Throwable) {
            }
            return try {
                val file = File(context.filesDir, CRASH_FILE_NAME)
                if (file.exists()) {
                    val content = file.readText()
                    if (content.isNotBlank()) content else null
                } else {
                    null
                }
            } catch (_: Throwable) {
                null
            }
        }

        fun clearSavedCrashTrace(context: Context) {
            try {
                context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                    .edit()
                    .remove(KEY_LAST_TRACE)
                    .remove(KEY_LAST_TIME)
                    .commit()
            } catch (_: Throwable) {
            }
            try {
                val file = File(context.filesDir, CRASH_FILE_NAME)
                if (file.exists()) file.delete()
            } catch (_: Throwable) {
            }
        }

        private fun resolveProcessName(): String {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                try {
                    return Application.getProcessName() ?: ""
                } catch (_: Throwable) {
                }
            }
            return try {
                File("/proc/self/cmdline").readText().trim('\u0000', ' ', '\n', '\r')
            } catch (_: Throwable) {
                ""
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        appContext = applicationContext

        // Avoid hooking the isolated :crash reporter process itself (API 26-35 safe)
        val procName = resolveProcessName()
        if (procName.endsWith(":crash")) return

        recordStage(this, "app_onCreate")

        val previousHandler = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, throwable ->
            try {
                val sw = StringWriter()
                throwable.printStackTrace(PrintWriter(sw))
                val trace = "Stage: $currentStage\n" +
                    "Thread: ${thread.name}\n" +
                    "Device: ${Build.MANUFACTURER} ${Build.MODEL} (Android ${Build.VERSION.RELEASE}, SDK ${Build.VERSION.SDK_INT})\n" +
                    "App: ${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE}) [${BuildConfig.APPLICATION_ID}]\n\n" +
                    sw.toString().take(4000)

                // Always persist crash trace synchronously BEFORE starting CrashActivity
                // so Android 10-15 background launch blocks never hide the root cause.
                saveCrashTrace(applicationContext, trace)

                val intent = Intent(this, CrashActivity::class.java).apply {
                    addFlags(
                        Intent.FLAG_ACTIVITY_NEW_TASK or
                            Intent.FLAG_ACTIVITY_CLEAR_TASK or
                            Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS
                    )
                    putExtra(CrashActivity.EXTRA_TRACE, trace)
                }
                startActivity(intent)

                // Give ActivityManager IPC a moment to receive the launch request before exit
                try {
                    Thread.sleep(250L)
                } catch (_: InterruptedException) {
                }

                Process.killProcess(Process.myPid())
                exitProcess(10)
            } catch (_: Throwable) {
                previousHandler?.uncaughtException(thread, throwable)
            }
        }
    }
}
