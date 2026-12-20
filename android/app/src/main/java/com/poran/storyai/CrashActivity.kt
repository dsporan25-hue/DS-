package com.poran.storyai

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.view.Gravity
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast

/**
 * Plain zero-dependency crash screen running in an isolated ":crash" process.
 * Shows the exact error if anything ever fails instead of silently exiting to home screen.
 */
class CrashActivity : Activity() {
    companion object {
        const val EXTRA_TRACE = "extra_crash_trace"
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val trace = intent?.getStringExtra(EXTRA_TRACE)
            ?: PoranApp.readSavedCrashTrace(this)
            ?: "Unknown startup error."
        val dp = resources.displayMetrics.density
        val pad = (20 * dp).toInt()

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#07070A"))
            setPadding(pad, (42 * dp).toInt(), pad, pad)
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        root.addView(
            TextView(this).apply {
                text = "PORAN STORY AI"
                textSize = 22f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor("#FF2D46"))
                gravity = Gravity.CENTER
            }
        )

        root.addView(
            TextView(this).apply {
                text = "অ্যাপটি চালু হতে একটি সমস্যা হয়েছে। নিচের তথ্যটি কপি করে পাঠালে সাথে সাথে ঠিক করা যাবে।"
                textSize = 14f
                setTextColor(Color.WHITE)
                gravity = Gravity.CENTER
                setPadding(0, (12 * dp).toInt(), 0, (16 * dp).toInt())
            }
        )

        val scroll = ScrollView(this).apply {
            setBackgroundColor(Color.parseColor("#13141B"))
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
            addView(
                TextView(this@CrashActivity).apply {
                    text = trace
                    textSize = 11f
                    typeface = Typeface.MONOSPACE
                    setTextColor(Color.parseColor("#E2E8F0"))
                    setPadding((14 * dp).toInt(), (14 * dp).toInt(), (14 * dp).toInt(), (14 * dp).toInt())
                    setTextIsSelectable(true)
                }
            )
        }
        root.addView(scroll)

        val buttonsRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, (16 * dp).toInt(), 0, 0)
        }

        buttonsRow.addView(
            Button(this).apply {
                text = "কপি করুন / Copy"
                setBackgroundColor(Color.parseColor("#252734"))
                setTextColor(Color.WHITE)
                layoutParams = LinearLayout.LayoutParams(0, (48 * dp).toInt(), 1f).apply {
                    marginEnd = (8 * dp).toInt()
                }
                setOnClickListener {
                    try {
                        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                        cm.setPrimaryClip(ClipData.newPlainText("PORAN Error", trace))
                        Toast.makeText(this@CrashActivity, "Error copied!", Toast.LENGTH_SHORT).show()
                    } catch (_: Throwable) {
                    }
                }
            }
        )

        buttonsRow.addView(
            Button(this).apply {
                text = "আবার চালু করুন"
                setBackgroundColor(Color.parseColor("#FF2D46"))
                setTextColor(Color.WHITE)
                layoutParams = LinearLayout.LayoutParams(0, (48 * dp).toInt(), 1f).apply {
                    marginStart = (8 * dp).toInt()
                }
                setOnClickListener {
                    PoranApp.clearSavedCrashTrace(this@CrashActivity)
                    val launch = Intent(this@CrashActivity, MainActivity::class.java).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
                    }
                    startActivity(launch)
                    finish()
                }
            }
        )

        root.addView(buttonsRow)
        setContentView(root)
    }
}
