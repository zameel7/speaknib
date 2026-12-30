package dev.zameel.speaknib.voice

import android.Manifest
import android.accessibilityservice.AccessibilityServiceInfo
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.ContactsContract
import android.provider.Settings
import android.view.accessibility.AccessibilityManager
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray

class SpeaknibModule : Module() {
  private val context: Context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  private val store by lazy { Store(context) }
  private var ear: Ear? = null

  override fun definition() = ModuleDefinition {
    Name("Speaknib")

    Events("onProgress", "onLevel")

    Function("state") {
      val on = context.getSystemService(AccessibilityManager::class.java)
        .getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
        .any { it.resolveInfo.serviceInfo.packageName == context.packageName }
      mapOf("button" to on, "auto" to store.auto, "size" to store.size, "opacity" to store.opacity, "resting" to store.resting, "model" to store.model, "lang" to store.lang, "downloaded" to store.downloaded(), "languages" to store.languages.map { mapOf("model" to it.first, "lang" to it.second) }, "welcomed" to store.prefs.getBoolean("welcomed", false))
    }

    AsyncFunction("download") Coroutine { file: String, url: String, size: Double, sha256: String ->
      withContext(Dispatchers.IO) {
        store.download(file, url, size.toLong(), sha256) { sendEvent("onProgress", mapOf("file" to file, "done" to it)) }
      }
    }

    Function("choose") { model: String, lang: String -> store.choose(model, lang) }

    Function("detect") { store.detect() }

    Function("read") { name: String -> Engine.read(Engine.of(context), name) }

    Function("write") { name: String, json: String -> Engine.write(Engine.of(context), name, json) }

    Function("copy") { text: String -> context.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("Speaknib", text)) }

    Function("forget") { at: Double -> Engine.forget(Engine.of(context), at.toLong()) }

    AsyncFunction("readContacts") Coroutine { ->
      withContext(Dispatchers.IO) { contacts().also { Engine.write(Engine.of(context), "names", JSONArray(it).toString()) }.size }
    }

    Function("setButton") { size: Double, opacity: Double -> store.setButton(size.toFloat(), opacity.toFloat()) }

    Function("rest") { on: Boolean -> store.rest(on) }

    Function("setLanguages") { all: List<Map<String, String>> -> store.languages = all.map { it.getValue("model") to it.getValue("lang") } }

    Function("setWelcomed") { done: Boolean -> store.prefs.edit().putBoolean("welcomed", done).apply() }

    Function("listen") {
      ear?.stop()
      ear = if (context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) null
      else Ear { sendEvent("onLevel", mapOf("level" to it)) }
    }

    Function("stopListening") { hush() }

    OnActivityEntersBackground { hush() }

    OnDestroy { hush() }

    Function("openButtonSettings") { open(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) }

    Function("openAppInfo") { open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null))) }
  }

  /** Names only: no numbers, addresses or anything else. */
  private fun contacts(): List<String> {
    if (context.checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) return emptyList()
    val name = ContactsContract.Contacts.DISPLAY_NAME_PRIMARY
    val all = sortedSetOf<String>()
    context.contentResolver.query(ContactsContract.Contacts.CONTENT_URI, arrayOf(name), null, null, null)?.use { row ->
      while (row.moveToNext()) row.getString(0)?.trim()?.takeIf { it.any(Char::isLetter) && '@' !in it }?.let(all::add)
    }
    return all.toList()
  }

  private fun hush() {
    ear?.stop()
    ear = null
  }

  private fun open(intent: Intent) = context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}
