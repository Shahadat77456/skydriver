package com.skydriver.app

import android.content.Intent
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Exposes the Android AccessibilityService phone control to the web UI.
 * All actions run on the phone; nothing is uploaded from here.
 */
@CapacitorPlugin(name = "SkydriverPhone")
class SkydriverPhonePlugin : Plugin() {

    @PluginMethod
    fun getStatus(call: PluginCall) {
        val result = JSObject()
        result.put(
            "accessibilityEnabled",
            SkydriverPhoneController.isAccessibilityEnabled(context),
        )
        result.put("serviceConnected", SkydriverPhoneController.service() != null)
        result.put("packageName", context.packageName)
        call.resolve(result)
    }

    @PluginMethod
    fun openAccessibilitySettings(call: PluginCall) {
        if (SkydriverPhoneController.openAccessibilitySettings(context)) {
            call.resolve()
        } else {
            call.reject("settings_failed")
        }
    }

    @PluginMethod
    fun openAppSettings(call: PluginCall) {
        if (SkydriverPhoneController.openAppSettings(context)) {
            call.resolve()
        } else {
            call.reject("settings_failed")
        }
    }

    @PluginMethod
    fun openTestScreen(call: PluginCall) {
        try {
            val intent = Intent(context, SkydriverTestActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            call.resolve()
        } catch (_: Exception) {
            call.reject("test_screen_failed")
        }
    }

    @PluginMethod
    fun readScreen(call: PluginCall) {
        if (SkydriverPhoneController.service() == null) {
            call.reject("service_off")
            return
        }
        val snapshot = SkydriverPhoneController.readScreen()
        if (snapshot == null) {
            call.reject("no_screen")
            return
        }
        val result = JSObject()
        result.put("packageName", snapshot.packageName)
        val array = JSArray()
        for (el in snapshot.elements) {
            val item = JSObject()
            item.put("id", el.id)
            item.put("text", el.text)
            item.put("desc", el.desc)
            item.put("className", el.className)
            item.put("clickable", el.clickable)
            item.put("editable", el.editable)
            item.put("scrollable", el.scrollable)
            val bounds = JSObject()
            bounds.put("left", el.bounds.left)
            bounds.put("top", el.bounds.top)
            bounds.put("right", el.bounds.right)
            bounds.put("bottom", el.bounds.bottom)
            item.put("bounds", bounds)
            array.put(item)
        }
        result.put("elements", array)
        call.resolve(result)
    }

    @PluginMethod
    fun tap(call: PluginCall) {
        if (SkydriverPhoneController.service() == null) {
            call.reject("service_off")
            return
        }
        val id = call.getInt("id")
        if (id == null) {
            call.reject("bad_element")
            return
        }
        if (SkydriverPhoneController.tap(id)) call.resolve() else call.reject("failed")
    }

    @PluginMethod
    fun type(call: PluginCall) {
        if (SkydriverPhoneController.service() == null) {
            call.reject("service_off")
            return
        }
        val text = call.getString("text") ?: ""
        val id = call.getInt("id")
        if (SkydriverPhoneController.type(id, text)) call.resolve() else call.reject("failed")
    }

    @PluginMethod
    fun scroll(call: PluginCall) {
        if (SkydriverPhoneController.service() == null) {
            call.reject("service_off")
            return
        }
        val id = call.getInt("id")
        val direction = call.getString("direction") ?: "forward"
        if (SkydriverPhoneController.scroll(id, direction)) call.resolve() else call.reject("failed")
    }

    @PluginMethod
    fun back(call: PluginCall) {
        if (SkydriverPhoneController.service() == null) {
            call.reject("service_off")
            return
        }
        if (SkydriverPhoneController.back()) call.resolve() else call.reject("failed")
    }

    @PluginMethod
    fun openApp(call: PluginCall) {
        val packageName = call.getString("packageName") ?: ""
        if (SkydriverPhoneController.openApp(context, packageName)) {
            call.resolve()
        } else {
            call.reject("app_not_found")
        }
    }
}
