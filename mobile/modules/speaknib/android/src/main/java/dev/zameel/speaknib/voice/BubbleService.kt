package dev.zameel.speaknib.voice

import android.Manifest
import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.PixelFormat
import android.graphics.Rect
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityWindowInfo
import android.widget.Toast

/**
 * Shows the voice button above whatever keyboard is open, listens, and types.
 *
 * It opens the microphone itself, without a foreground service: Android lets accessibility services record, but
 * refuses a microphone foreground service started while the app is closed.
 */
class BubbleService : AccessibilityService(), Bubble.Actions {
  private val ui = Handler(Looper.getMainLooper())
  private val models = ModelCache()
  private lateinit var store: Store
  private lateinit var manager: WindowManager
  private lateinit var bubble: Bubble
  private lateinit var place: WindowManager.LayoutParams
  private var shown = false
  private var keyboardTop = 0
  private var dictation: Dictation? = null

  /** Where the button sits: from the right edge, and above the keyboard. */
  private var right = 0
  private var above = 0

  private val refresh = Runnable { refresh() }

  override fun onServiceConnected() {
    store = Store(this)
    manager = getSystemService(WindowManager::class.java)
    bubble = Bubble(this, this)
    right = store.prefs.getInt("right", px(12))
    // clear of the send button that chat apps have right above the keyboard
    above = store.prefs.getInt("above", px(76))
    place = WindowManager.LayoutParams(
      WindowManager.LayoutParams.WRAP_CONTENT,
      WindowManager.LayoutParams.WRAP_CONTENT,
      WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
      PixelFormat.TRANSLUCENT,
    ).apply {
      gravity = Gravity.TOP or Gravity.RIGHT
      if (Build.VERSION.SDK_INT >= 30) fitInsetsTypes = 0
    }
    later()
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent) = later()

  override fun onInterrupt() = Unit

  /** Events come in bursts while a keyboard slides in. */
  private fun later() {
    ui.removeCallbacks(refresh)
    ui.postDelayed(refresh, 120)
  }

  private fun refresh() {
    val keyboard = windows.firstOrNull { it.type == AccessibilityWindowInfo.TYPE_INPUT_METHOD }
    val area = Rect().also { keyboard?.getBoundsInScreen(it) }
    if (!area.isEmpty) keyboardTop = area.top
    // while listening it stays, even when the keyboard closes
    if (dictation != null || (!area.isEmpty && !inPassword())) show() else hide()
  }

  private fun show() {
    bubble.speak(store.lang.takeIf { store.ready().size > 1 })
    place.x = right.coerceIn(0, maxOf(0, resources.displayMetrics.widthPixels - px(if (bubble.open) Bubble.OPEN else Bubble.HEIGHT)))
    // the words come above the button, which stays where it is
    place.y = (keyboardTop - px(Bubble.HEIGHT) - above).coerceIn(bubble.extra, maxOf(bubble.extra, resources.displayMetrics.heightPixels - px(Bubble.HEIGHT))) - bubble.extra
    if (shown) manager.updateViewLayout(bubble, place) else manager.addView(bubble, place)
    shown = true
  }

  private fun hide() {
    if (shown) manager.removeView(bubble)
    shown = false
  }

  private fun look(state: Bubble.State) {
    bubble.show(state)
    if (shown) show()
  }

  override fun tap() = if (dictation == null) begin(Bubble.State.Listening) else release()

  override fun hold() {
    if (dictation == null) begin(Bubble.State.Holding)
  }

  override fun release() {
    dictation?.let {
      look(Bubble.State.Finishing)
      it.stop()
    }
  }

  private fun begin(state: Bubble.State) {
    val lang = store.lang
    val model = store.model?.let(store::file)?.takeIf { it.isFile }
    if (lang == null || model == null || checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
      say(R.string.speaknib_setup)
      packageManager.getLaunchIntentForPackage(packageName)?.let { startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
      return
    }
    look(state)
    dictation = Dictation(
      models, model.path, lang,
      heard = { text, level -> ui.post { if (dictation != null) bubble.hear(text, level) } },
      done = { result -> ui.post { finished(result, lang) } },
    )
  }

  override fun nextLanguage() {
    store.next()
    show()
  }

  override fun cancel() {
    dictation?.cancel()
  }

  private fun finished(result: Dictation.Result, lang: String) {
    dictation = null
    // the service may have been turned off meanwhile
    if (!::bubble.isInitialized || gone) return
    look(Bubble.State.Idle)
    when (result) {
      is Dictation.Result.Text -> if (result.text.isEmpty()) say(R.string.speaknib_nothing) else if (!type(result.text, lang)) say(R.string.speaknib_copied)
      is Dictation.Result.Failed -> Toast.makeText(this, result.why ?: getString(R.string.speaknib_silent), Toast.LENGTH_LONG).show()
      Dictation.Result.Silent -> say(R.string.speaknib_silent)
      Dictation.Result.Cancelled -> Unit
    }
    later()
  }

  override fun drag(dx: Float, dy: Float) {
    right = place.x - dx.toInt()
    above = keyboardTop - px(Bubble.HEIGHT) - (place.y + bubble.extra + dy.toInt())
    show()
  }

  override fun dropped() {
    right = place.x
    above = keyboardTop - px(Bubble.HEIGHT) - place.y - bubble.extra
    store.prefs.edit().putInt("right", right).putInt("above", above).apply()
  }

  private var gone = false

  override fun onDestroy() {
    gone = true
    ui.removeCallbacks(refresh)
    dictation?.cancel()
    if (::manager.isInitialized) hide()
    models.clear()
    super.onDestroy()
  }

  private fun say(text: Int) = Toast.makeText(this, text, Toast.LENGTH_LONG).show()

  private fun px(dp: Int) = (dp * resources.displayMetrics.density).toInt()
}
