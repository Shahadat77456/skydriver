package com.skydriver.app

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Path
import android.graphics.Rect
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.view.accessibility.AccessibilityNodeInfo

/** One element from the current screen, as text only. */
data class ScreenElement(
    val id: Int,
    val text: String,
    val desc: String,
    val className: String,
    val clickable: Boolean,
    val editable: Boolean,
    val scrollable: Boolean,
    val bounds: Rect,
    val node: AccessibilityNodeInfo,
)

data class ScreenSnapshot(
    val packageName: String,
    val elements: List<ScreenElement>,
)

/**
 * Reads the active screen as a numbered list of text elements and runs the
 * phone actions. No screenshots are taken and nothing is sent off the phone.
 */
object SkydriverPhoneController {
    const val MAX_ELEMENTS = 80
    private const val MAX_TEXT = 160

    fun service(): SkydriverAccessibilityService? = SkydriverAccessibilityService.instance

    fun isAccessibilityEnabled(context: Context): Boolean {
        if (SkydriverAccessibilityService.instance != null) return true
        val expected = ComponentName(context, SkydriverAccessibilityService::class.java)
        val enabled = try {
            Settings.Secure.getString(
                context.contentResolver,
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
            )
        } catch (_: Exception) {
            null
        } ?: return false
        return enabled.split(':').any { raw ->
            val name = ComponentName.unflattenFromString(raw.trim())
            name != null &&
                name.packageName == expected.packageName &&
                name.className == expected.className
        }
    }

    /** Numbered list of screen elements: text, description, type and bounds. */
    fun readScreen(): ScreenSnapshot? {
        val svc = service() ?: return null
        val root = try {
            svc.rootInActiveWindow
        } catch (_: Exception) {
            null
        } ?: return null
        val nodes = ArrayList<AccessibilityNodeInfo>()
        collect(root, nodes, MAX_ELEMENTS)
        val elements = nodes.mapIndexed { index, node ->
            val rect = Rect()
            try {
                node.getBoundsInScreen(rect)
            } catch (_: Exception) {
                // Keep empty bounds.
            }
            val password = try {
                node.isPassword
            } catch (_: Exception) {
                false
            }
            ScreenElement(
                id = index + 1,
                text = if (password) "[hidden]" else clean(node.text),
                desc = clean(node.contentDescription),
                className = node.className?.toString().orEmpty(),
                clickable = try { node.isClickable } catch (_: Exception) { false },
                editable = try { node.isEditable } catch (_: Exception) { false },
                scrollable = try { node.isScrollable } catch (_: Exception) { false },
                bounds = rect,
                node = node,
            )
        }
        val pkg = root.packageName?.toString() ?: svc.packageName
        return ScreenSnapshot(pkg, elements)
    }

    /** Find a listed element by its visible words. Used by the test screen. */
    fun findByText(words: String): ScreenElement? {
        val wanted = words.trim().lowercase()
        if (wanted.isEmpty()) return null
        val elements = readScreen()?.elements ?: return null
        return elements.firstOrNull {
            it.text.lowercase() == wanted || it.desc.lowercase() == wanted
        } ?: elements.firstOrNull {
            it.text.lowercase().contains(wanted) || it.desc.lowercase().contains(wanted)
        }
    }

    /** Tap an element from the last read. Falls back to a screen gesture tap. */
    fun tap(id: Int): Boolean {
        val svc = service() ?: return false
        val element = elementAt(id) ?: return false
        var node: AccessibilityNodeInfo? = element.node
        while (node != null) {
            val clickable = try {
                node.isClickable
            } catch (_: Exception) {
                false
            }
            if (clickable) {
                try {
                    if (node.performAction(AccessibilityNodeInfo.ACTION_CLICK)) return true
                } catch (_: Exception) {
                    // Fall through to the gesture tap.
                }
            }
            node = try {
                node.parent
            } catch (_: Exception) {
                null
            }
        }
        return tapBounds(svc, element.bounds)
    }

    /** Type text into element `id`, or into the first text field when id is null. */
    fun type(id: Int?, text: String): Boolean {
        val svc = service() ?: return false
        val root = try {
            svc.rootInActiveWindow
        } catch (_: Exception) {
            null
        }
        val node = if (id != null) elementAt(id)?.node else findEditable(root)
        if (node == null) return false
        if (!supportsSetText(node)) return false
        return try {
            if (!node.isFocused) node.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
            val args = Bundle()
            args.putCharSequence(
                AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE,
                text,
            )
            node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
        } catch (_: Exception) {
            false
        }
    }

    /** Scroll element `id` or the first scroll list. Falls back to a swipe. */
    fun scroll(id: Int?, direction: String): Boolean {
        val svc = service() ?: return false
        val forward = when (direction.trim().lowercase()) {
            "backward", "back", "up" -> false
            else -> true
        }
        val action = if (forward) {
            AccessibilityNodeInfo.ACTION_SCROLL_FORWARD
        } else {
            AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD
        }
        val snapshot = readScreen()
        val target = if (id != null) {
            snapshot?.elements?.firstOrNull { it.id == id }
        } else {
            snapshot?.elements?.firstOrNull { it.scrollable }
        }
        var node: AccessibilityNodeInfo? = target?.node
        while (node != null) {
            val scrollable = try {
                node.isScrollable
            } catch (_: Exception) {
                false
            }
            if (scrollable) {
                try {
                    if (node.performAction(action)) return true
                } catch (_: Exception) {
                    // Fall through to the swipe.
                }
            }
            node = try {
                node.parent
            } catch (_: Exception) {
                null
            }
        }
        return swipe(svc, forward)
    }

    fun back(): Boolean {
        val svc = service() ?: return false
        return try {
            svc.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)
        } catch (_: Exception) {
            false
        }
    }

    fun openApp(context: Context, packageName: String): Boolean {
        val pkg = packageName.trim()
        if (pkg.isEmpty()) return false
        val launch = try {
            context.packageManager.getLaunchIntentForPackage(pkg)
        } catch (_: Exception) {
            null
        } ?: return false
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return try {
            context.startActivity(launch)
            true
        } catch (_: Exception) {
            false
        }
    }

    fun openAccessibilitySettings(context: Context): Boolean {
        val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return try {
            context.startActivity(intent)
            true
        } catch (_: Exception) {
            false
        }
    }

    fun openAppSettings(context: Context): Boolean {
        val intent = Intent(
            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            Uri.parse("package:${context.packageName}"),
        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return try {
            context.startActivity(intent)
            true
        } catch (_: Exception) {
            false
        }
    }

    private fun elementAt(id: Int): ScreenElement? {
        return readScreen()?.elements?.firstOrNull { it.id == id }
    }

    private fun collect(
        node: AccessibilityNodeInfo,
        out: MutableList<AccessibilityNodeInfo>,
        limit: Int,
    ) {
        if (out.size >= limit) return
        val rect = Rect()
        try {
            node.getBoundsInScreen(rect)
        } catch (_: Exception) {
            // Keep empty bounds.
        }
        val visible = try { node.isVisibleToUser } catch (_: Exception) { false }
        val text = clean(node.text)
        val desc = clean(node.contentDescription)
        val editable = try { node.isEditable } catch (_: Exception) { false }
        val clickable = try { node.isClickable } catch (_: Exception) { false }
        val scrollable = try { node.isScrollable } catch (_: Exception) { false }
        val useful = text.isNotEmpty() || desc.isNotEmpty() || editable || clickable || scrollable
        if (visible && rect.width() > 0 && rect.height() > 0 && useful) {
            out.add(node)
        }
        if (out.size >= limit) return
        val count = try {
            node.childCount
        } catch (_: Exception) {
            0
        }
        for (i in 0 until count) {
            val child = try {
                node.getChild(i)
            } catch (_: Exception) {
                null
            } ?: continue
            collect(child, out, limit)
            if (out.size >= limit) return
        }
    }

    private fun findEditable(node: AccessibilityNodeInfo?): AccessibilityNodeInfo? {
        if (node == null) return null
        val editable = try { node.isEditable } catch (_: Exception) { false }
        val visible = try { node.isVisibleToUser } catch (_: Exception) { false }
        if (editable && visible) return node
        val count = try {
            node.childCount
        } catch (_: Exception) {
            0
        }
        for (i in 0 until count) {
            val child = try {
                node.getChild(i)
            } catch (_: Exception) {
                null
            }
            val found = findEditable(child)
            if (found != null) return found
        }
        return null
    }

    private fun supportsSetText(node: AccessibilityNodeInfo): Boolean {
        val editable = try { node.isEditable } catch (_: Exception) { false }
        if (editable) return true
        return try {
            node.actionList.any {
                it.id == AccessibilityNodeInfo.AccessibilityAction.ACTION_SET_TEXT.id
            }
        } catch (_: Exception) {
            false
        }
    }

    private fun tapBounds(svc: AccessibilityService, bounds: Rect): Boolean {
        if (bounds.width() <= 0 || bounds.height() <= 0) return false
        return try {
            val path = Path()
            path.moveTo(bounds.exactCenterX(), bounds.exactCenterY())
            val stroke = GestureDescription.StrokeDescription(path, 0, 60)
            svc.dispatchGesture(GestureDescription.Builder().addStroke(stroke).build(), null, null)
        } catch (_: Exception) {
            false
        }
    }

    private fun swipe(svc: AccessibilityService, forward: Boolean): Boolean {
        return try {
            val metrics = svc.resources.displayMetrics
            val x = metrics.widthPixels / 2f
            val startY = metrics.heightPixels * (if (forward) 0.72f else 0.28f)
            val endY = metrics.heightPixels * (if (forward) 0.28f else 0.72f)
            val path = Path()
            path.moveTo(x, startY)
            path.lineTo(x, endY)
            val stroke = GestureDescription.StrokeDescription(path, 0, 350)
            svc.dispatchGesture(GestureDescription.Builder().addStroke(stroke).build(), null, null)
        } catch (_: Exception) {
            false
        }
    }

    private fun clean(value: CharSequence?): String {
        if (value == null) return ""
        val text = value.toString().replace(Regex("\\s+"), " ").trim()
        return if (text.length > MAX_TEXT) text.substring(0, MAX_TEXT - 1) + "…" else text
    }
}
