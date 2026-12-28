package com.skydriver.app

import android.app.Activity
import android.graphics.Typeface
import android.os.Bundle
import android.text.InputType
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

/**
 * Stage 2 test screen with real Android views: text, a button, a text field,
 * a scroll list and a back action. The buttons call the same accessibility
 * actions the assistant will use. Replace with real screens in later stages.
 */
class SkydriverTestActivity : Activity() {
    private lateinit var status: TextView
    private lateinit var output: TextView
    private lateinit var tapCount: TextView
    private lateinit var field: EditText
    private var taps = 0

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val dp = resources.displayMetrics.density
        fun px(value: Int) = (value * dp).toInt()

        val scroll = ScrollView(this)
        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(px(16), px(16), px(16), px(16))
        }
        scroll.addView(column)

        fun add(view: View) {
            column.addView(
                view,
                LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                ).apply { bottomMargin = px(12) },
            )
        }

        add(TextView(this).apply {
            text = "PocketPilot test screen"
            textSize = 22f
            setTypeface(typeface, Typeface.BOLD)
        })

        status = TextView(this).apply {
            text = if (SkydriverAccessibilityService.instance != null) {
                "Phone control is on. Use a test button below."
            } else {
                "Phone control is off. Turn on PocketPilot phone control in Android accessibility settings, then come back."
            }
            textSize = 15f
        }
        add(status)

        add(Button(this).apply {
            text = "Read screen"
            setOnClickListener { runRead() }
        })

        output = TextView(this).apply {
            text = "Screen text appears here."
            textSize = 13f
            typeface = Typeface.MONOSPACE
        }
        add(output)

        tapCount = TextView(this).apply {
            text = "Taps: 0"
            textSize = 15f
        }
        add(Button(this).apply {
            text = "Tap target"
            setOnClickListener {
                taps += 1
                tapCount.text = "Taps: $taps"
                status.text = "Tap target pressed."
            }
        })
        add(tapCount)
        add(Button(this).apply {
            text = "Test tap action"
            setOnClickListener {
                if (SkydriverPhoneController.service() == null) {
                    status.text = "Phone control is off."
                    return@setOnClickListener
                }
                val element = SkydriverPhoneController.findByText("Tap target")
                if (element == null) {
                    status.text = "Could not find the Tap target button on screen."
                    return@setOnClickListener
                }
                val ok = SkydriverPhoneController.tap(element.id)
                status.text = if (ok) {
                    "Sent tap to element #${element.id} (Tap target)."
                } else {
                    "Tap failed for element #${element.id}."
                }
            }
        })

        field = EditText(this).apply {
            hint = "Type test field"
            inputType = InputType.TYPE_CLASS_TEXT
        }
        add(field)
        add(Button(this).apply {
            text = "Test type action"
            setOnClickListener {
                if (SkydriverPhoneController.service() == null) {
                    status.text = "Phone control is off."
                    return@setOnClickListener
                }
                val snapshot = SkydriverPhoneController.readScreen()
                val target = snapshot?.elements?.firstOrNull { it.editable }
                if (target == null) {
                    status.text = "Could not find a text field on screen."
                    return@setOnClickListener
                }
                val ok = SkydriverPhoneController.type(target.id, "PocketPilot typed this")
                status.text = if (ok) {
                    "Typed into element #${target.id}."
                } else {
                    "Type failed for element #${target.id}."
                }
            }
        })

        val list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        for (i in 1..30) {
            list.addView(TextView(this).apply {
                text = "List item $i"
                textSize = 15f
                setPadding(0, px(6), 0, px(6))
            })
        }
        val scrollFrame = ScrollView(this).apply {
            contentDescription = "Test list"
            addView(list)
        }
        column.addView(
            scrollFrame,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                px(180),
            ).apply { bottomMargin = px(12) },
        )

        add(Button(this).apply {
            text = "Test scroll action"
            setOnClickListener {
                if (SkydriverPhoneController.service() == null) {
                    status.text = "Phone control is off."
                    return@setOnClickListener
                }
                val snapshot = SkydriverPhoneController.readScreen()
                val target = snapshot?.elements?.firstOrNull {
                    it.scrollable && it.desc == "Test list"
                } ?: snapshot?.elements?.firstOrNull { it.scrollable }
                val ok = SkydriverPhoneController.scroll(target?.id, "forward")
                status.text = if (ok) {
                    "Scrolled the test list. Tap Read screen to see new items."
                } else {
                    "Scroll failed. Could not find a scroll list."
                }
            }
        })

        add(Button(this).apply {
            text = "Test back action"
            setOnClickListener {
                if (SkydriverPhoneController.service() == null) {
                    status.text = "Phone control is off."
                    return@setOnClickListener
                }
                val ok = SkydriverPhoneController.back()
                if (!ok) status.text = "Back failed."
            }
        })

        setContentView(scroll)
    }

    private fun runRead() {
        if (SkydriverPhoneController.service() == null) {
            status.text = "Phone control is off."
            return
        }
        val snapshot = SkydriverPhoneController.readScreen()
        if (snapshot == null) {
            status.text = "No screen to read."
            output.text = ""
            return
        }
        status.text = "Read ${snapshot.elements.size} elements from ${snapshot.packageName}."
        if (snapshot.elements.isEmpty()) {
            output.text = "(no text elements)"
            return
        }
        output.text = snapshot.elements.joinToString("\n") { el ->
            buildString {
                append(el.id)
                val label = when {
                    el.text.isNotEmpty() -> "\"${el.text}\""
                    el.desc.isNotEmpty() -> "desc \"${el.desc}\""
                    else -> ""
                }
                if (label.isNotEmpty()) append(" ").append(label)
                val tags = ArrayList<String>()
                if (el.clickable) tags.add("button")
                if (el.editable) tags.add("field")
                if (el.scrollable) tags.add("scroll")
                if (tags.isNotEmpty()) append(" [").append(tags.joinToString(",")).append("]")
                val kind = el.className.substringAfterLast('.')
                if (kind.isNotEmpty()) append(" ").append(kind)
            }
        }
    }
}
