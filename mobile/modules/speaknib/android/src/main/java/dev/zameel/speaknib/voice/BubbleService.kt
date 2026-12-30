package dev.zameel.speaknib.voice

import android.Manifest
import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.content.SharedPreferences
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

  /** From the settings of the app. Kept here: Android holds listeners weakly. */
  private val changes = SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
    if (key == "size" || key == "opacity") ui.post { redraw() }
    if (key == "restUntil" || key == "auto" || key == "languages") later()
  }

  private fun redraw() {
    if (gone || dictation != null) return
    hide()
    bubble = Bubble(this, store.size, store.opacity, this)
    later()
  }

  override fun onServiceConnected() {
    store = Store(this)
    manager = getSystemService(WindowManager::class.java)
    bubble = Bubble(this, store.size, store.opacity, this)
    store.prefs.registerOnSharedPreferenceChangeListener(changes)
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
    if (dictation != null || (!area.isEmpty && !store.resting && !inPassword())) show() else hide()
  }

  private fun show() {
    bubble.speak(if (store.auto) Bubble.AUTO else store.lang.takeIf { store.ready().size > 1 })
    place.x = right.coerceIn(0, maxOf(0, resources.displayMetrics.widthPixels - size(if (bubble.open) Bubble.OPEN else Bubble.HEIGHT)))
    // the words come above the button, which stays where it is
    place.y = (keyboardTop - size(Bubble.HEIGHT) - above).coerceIn(bubble.extra, maxOf(bubble.extra, resources.displayMetrics.heightPixels - size(Bubble.HEIGHT))) - bubble.extra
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
    val among = store.among()
    if (among == null || checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
      say(R.string.speaknib_setup)
      packageManager.getLaunchIntentForPackage(packageName)?.let { startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
      return
    }
    look(state)
    dictation = Dictation(
      Engine.of(this), among, place(),
      heard = { text, level -> ui.post { if (dictation != null) bubble.hear(text, level) } },
      done = { result -> ui.post { finished(result) } },
    )
  }

  override fun nextLanguage() {
    store.next()
    show()
  }

  override fun cancel() {
    dictation?.cancel()
  }

  private fun finished(result: Dictation.Result) {
    dictation = null
    // the service may have been turned off meanwhile
    if (!::bubble.isInitialized || gone) return
    look(Bubble.State.Idle)
    when (result) {
      is Dictation.Result.Text -> {
        if (result.text.isNotEmpty() && store.auto) store.spoke(result.lang)
        if (result.text.isEmpty()) say(R.string.speaknib_nothing) else if (!type(result.text, result.lang)) say(R.string.speaknib_copied)
      }
      is Dictation.Result.Failed -> Toast.makeText(this, result.why ?: getString(R.string.speaknib_silent), Toast.LENGTH_LONG).show()
      Dictation.Result.Silent -> say(R.string.speaknib_silent)
      Dictation.Result.Cancelled -> Unit
    }
    later()
  }

  override fun drag(dx: Float, dy: Float) {
    right = place.x - dx.toInt()
    above = keyboardTop - size(Bubble.HEIGHT) - (place.y + bubble.extra + dy.toInt())
    show()
  }

  override fun dropped() {
    // to the top of the screen: out of the way for a while
    if (dictation == null && place.y < px(48)) {
      right = store.prefs.getInt("right", px(12))
      above = store.prefs.getInt("above", px(76))
      store.rest(true)
      return say(R.string.speaknib_resting)
    }
    right = place.x
    above = keyboardTop - size(Bubble.HEIGHT) - place.y - bubble.extra
    store.prefs.edit().putInt("right", right).putInt("above", above).apply()
  }

  private var gone = false

  override fun onTrimMemory(level: Int) {
    super.onTrimMemory(level)
    if (level >= TRIM_MEMORY_BACKGROUND && dictation == null) Engine.rest(Engine.of(this))
  }

  override fun onDestroy() {
    gone = true
    ui.removeCallbacks(refresh)
    dictation?.cancel()
    if (::manager.isInitialized) hide()
    if (::store.isInitialized) store.prefs.unregisterOnSharedPreferenceChangeListener(changes)
    Engine.rest(Engine.of(this))
    super.onDestroy()
  }

  private fun say(text: Int) = Toast.makeText(this, text, Toast.LENGTH_LONG).show()

  private fun px(dp: Int) = (dp * resources.displayMetrics.density).toInt()

  /** A length of the button, which can be larger or smaller. */
  private fun size(dp: Int) = (dp * resources.displayMetrics.density * store.size).toInt()
}
