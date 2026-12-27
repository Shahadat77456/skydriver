package com.skydriver.app

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.view.accessibility.AccessibilityEvent

/**
 * Stage 2 phone control. The user turns this service on by hand in Android
 * accessibility settings. The service keeps one reference so the plugin can
 * read the active screen as text and run tap, type, scroll, back and open app.
 * It never takes screenshots and it does not store screen content.
 */
class SkydriverAccessibilityService : AccessibilityService() {

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
    }

    override fun onUnbind(intent: Intent?): Boolean {
        if (instance === this) instance = null
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        if (instance === this) instance = null
        super.onDestroy()
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // The screen is read on demand by the plugin. Events are not stored.
    }

    override fun onInterrupt() {}

    companion object {
        @Volatile
        var instance: SkydriverAccessibilityService? = null
    }
}
