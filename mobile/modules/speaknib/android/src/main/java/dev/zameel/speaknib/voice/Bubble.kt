package dev.zameel.speaknib.voice

import android.annotation.SuppressLint
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Canvas
import android.graphics.ColorFilter
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import java.util.Locale
import kotlin.math.abs

private const val INK = 0xFF1D2433.toInt()
private const val AMBER = 0xFFFFB627.toInt()
private const val AMBER_HELD = 0xFFE09A0C.toInt()
private const val SKY = 0xFFD3E3F6.toInt()
private const val WHITE = 0xFFFFFFFF.toInt()
private const val SOFT = 0xFF5F6066.toInt()

/** How long a press has to last to be a hold, in ms. */
private const val HOLD = 260L

/**
 * The button over other apps: the nib of the logo on its amber. Hold it while talking, or tap it and tap again. While
 * listening, the voice is drawn next to it and the words stand above. The look is from Rabeeh T A's Speaknib for Android.
 */
@SuppressLint("ViewConstructor")
internal class Bubble(context: Context, private val size: Float, private val solid: Float, private val actions: Actions) : LinearLayout(context) {
  interface Actions {
    fun tap()
    fun hold()
    fun release()
    fun cancel()
    fun nextLanguage()
    fun drag(dx: Float, dy: Float)
    fun dropped()
  }

  enum class State { Idle, Holding, Listening, Finishing }

  private val dp = resources.displayMetrics.density * size
  @Suppress("DEPRECATION") // its replacement needs Android 12
  private val motor = context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator?

  private val words = TextView(context).apply {
    setTextColor(INK)
    textSize = 15f * size
    setLines(2)
  }
  private val heading = TextView(context).apply {
    setTextColor(SOFT)
    textSize = 12f * size
    typeface = Typeface.MONOSPACE
  }
  private val card = LinearLayout(context).apply {
    orientation = VERTICAL
    setPadding(px(14), px(9), px(14), px(10))
    background = GradientDrawable().apply {
      cornerRadius = 18 * dp
      setColor(WHITE)
      setStroke(px(1), 0xFFC9CDD6.toInt())
    }
    addView(heading)
    addView(words, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT))
  }
  private val close = ImageView(context).apply {
    setImageResource(R.drawable.speaknib_close)
    imageTintList = ColorStateList.valueOf(INK)
    scaleType = ImageView.ScaleType.CENTER
    contentDescription = context.getString(R.string.speaknib_cancel)
    background = Slab(dp, SKY, ROUND)
    setPadding(0, 0, 0, px(DROP))
    setOnClickListener {
      feel(Feel.Cancel)
      actions.cancel()
    }
  }
  private val wave = Wave(context).apply {
    background = Slab(dp, SKY, ROUND)
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
  }
  private val main = Main(context)
  /** The language in use, for people who speak several: a tap goes to the next one. */
  private val language = TextView(context).apply {
    setTextColor(INK)
    textSize = 14f * size
    typeface = Typeface.DEFAULT_BOLD
    gravity = Gravity.CENTER
    minWidth = px(48)
    setPadding(px(12), 0, px(12), px(DROP))
    background = Slab(dp, SKY, 17f)
    setOnClickListener {
      feel(Feel.End)
      actions.nextLanguage()
    }
  }
  private var state = State.Idle
  private var code: String? = null

  /** What the words above the button add to its height, in pixels. */
  var extra = 0
    private set
  val open get() = state != State.Idle

  init {
    orientation = VERTICAL
    gravity = Gravity.END
    // the nib stays at the right edge, under the finger that holds it
    val row = LinearLayout(context).apply { gravity = Gravity.END }
    fun gap(w: Int) = LayoutParams(w, px(HEIGHT)).apply { marginEnd = px(6) }
    row.addView(close, gap(px(HEIGHT - DROP)))
    row.addView(language, gap(LayoutParams.WRAP_CONTENT))
    row.addView(Padded(context, wave), gap(px(118)))
    row.addView(main, LayoutParams(px(HEIGHT - DROP), px(HEIGHT)))
    addView(card, LayoutParams(px(OPEN), LayoutParams.WRAP_CONTENT).apply { bottomMargin = px(8) })
    addView(row)
    show(State.Idle)
  }

  /** Room for the bars inside the wave's slab. */
  private inner class Padded(context: Context, inner: Wave) : FrameLayout(context) {
    init {
      background = inner.background
      inner.background = null
      setPadding(px(16), px(8), px(16), px(8 + DROP))
      addView(inner)
    }
  }

  fun show(next: State) {
    val before = state
    state = next
    val talking = next == State.Holding || next == State.Listening
    speak(code)
    close.visibility = if (next == State.Listening) VISIBLE else GONE
    (wave.parent as View).visibility = if (open) VISIBLE else GONE
    if (talking && before == State.Idle) wave.quiet()
    if (next == State.Finishing) wave.level = null
    card.visibility = if (open) VISIBLE else GONE
    if (before == State.Idle) words.text = ""
    heading.setText(if (next == State.Finishing) R.string.speaknib_finishing else R.string.speaknib_listening)
    if (open) {
      card.measure(MeasureSpec.makeMeasureSpec(px(OPEN), MeasureSpec.EXACTLY), MeasureSpec.UNSPECIFIED)
      extra = card.measuredHeight + px(8)
    } else extra = 0
    // the finger is on the nib while it is held, so that stays
    val check = next == State.Listening || next == State.Finishing
    main.setImageResource(if (check) R.drawable.speaknib_check else R.drawable.speaknib_nib)
    main.imageTintList = if (check) ColorStateList.valueOf(INK) else null
    main.background = Slab(dp, if (next == State.Holding) AMBER_HELD else if (check) WHITE else AMBER, if (check) ROUND else 17f)
    main.contentDescription = context.getString(if (open) R.string.speaknib_stop else R.string.speaknib_start)
    main.isEnabled = next != State.Finishing
    alpha = if (open) 1f else solid
    main.alpha = if (next == State.Finishing) 0.6f else 1f
  }

  /** A language, or [AUTO]. Null when there is only one language, which needs no button. */
  fun speak(code: String?) {
    this.code = code
    language.visibility = if (code != null && !open) VISIBLE else GONE
    if (code == null) return
    language.text = if (code == AUTO) context.getString(R.string.speaknib_auto) else code.uppercase(Locale.ROOT)
    language.contentDescription = if (code == AUTO) context.getString(R.string.speaknib_detecting) else context.getString(R.string.speaknib_language, Locale.forLanguageTag(code).displayName)
  }

  fun hear(text: String, level: Float) {
    if (state == State.Finishing) return
    wave.level = minOf(1f, level * 4)
    if (text.isEmpty() || text == words.text.toString()) return
    words.text = text
    // the newest words are the interesting ones
    words.post { words.bringPointIntoView(words.length()) }
  }

  enum class Feel { Start, End, Cancel }

  /** Stronger than the usual touch feedback: the finger covers the button. */
  fun feel(what: Feel) {
    if (Build.VERSION.SDK_INT >= 29 && motor?.hasVibrator() == true) {
      motor.vibrate(VibrationEffect.createPredefined(when (what) {
        Feel.Start -> VibrationEffect.EFFECT_HEAVY_CLICK
        Feel.End -> VibrationEffect.EFFECT_CLICK
        Feel.Cancel -> VibrationEffect.EFFECT_DOUBLE_CLICK
      }))
    } else performHapticFeedback(if (what == Feel.Start) HapticFeedbackConstants.LONG_PRESS else HapticFeedbackConstants.VIRTUAL_KEY)
  }

  private fun px(n: Int) = (n * dp).toInt()

  /** Hold to talk, or tap to start and to finish. Drag to move. */
  private inner class Main(context: Context) : ImageView(context) {
    private val slop = ViewConfiguration.get(context).scaledTouchSlop
    private var fromX = 0f
    private var fromY = 0f
    private var dragging = false
    private var holding = false
    private val hold = Runnable {
      holding = true
      feel(Feel.Start)
      actions.hold()
    }

    init {
      scaleType = ScaleType.CENTER
      setPadding(0, 0, 0, px(DROP))
      // TalkBack and the like click
      setOnClickListener {
        feel(if (open) Feel.End else Feel.Start)
        actions.tap()
      }
    }

    private fun sink(down: Boolean) {
      animate().scaleX(if (down) 0.93f else 1f).scaleY(if (down) 0.93f else 1f).setDuration(110).start()
    }

    @SuppressLint("ClickableViewAccessibility") // a tap is passed on to performClick
    override fun onTouchEvent(e: MotionEvent): Boolean {
      when (e.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          if (!isEnabled) return false
          fromX = e.rawX
          fromY = e.rawY
          dragging = false
          holding = false
          sink(true)
          if (!open) postDelayed(hold, HOLD)
        }
        MotionEvent.ACTION_MOVE -> {
          if (!dragging && !holding && maxOf(abs(e.rawX - fromX), abs(e.rawY - fromY)) > slop) {
            dragging = true
            removeCallbacks(hold)
          }
          if (dragging) {
            actions.drag(e.rawX - fromX, e.rawY - fromY)
            fromX = e.rawX
            fromY = e.rawY
          }
        }
        MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
          removeCallbacks(hold)
          sink(false)
          if (holding) {
            holding = false
            feel(Feel.End)
            actions.release()
          } else if (dragging) actions.dropped()
          else if (e.actionMasked == MotionEvent.ACTION_UP) performClick()
        }
      }
      return true
    }

    override fun onDetachedFromWindow() {
      removeCallbacks(hold)
      if (holding) actions.release()
      holding = false
      super.onDetachedFromWindow()
    }
  }

  /** A flat key with a hard edge under it. */
  private class Slab(private val dp: Float, private val color: Int, private val corner: Float) : Drawable() {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)

    override fun draw(canvas: Canvas) {
      val line = 1.4f * dp
      val (l, t, r) = Triple(bounds.left + line / 2, bounds.top + line / 2, bounds.right - line / 2)
      val b = bounds.bottom - DROP * dp
      val round = minOf(corner * dp, (b - t) / 2)
      paint.style = Paint.Style.FILL
      paint.color = INK
      canvas.drawRoundRect(l, t + DROP * dp - line / 2, r, bounds.bottom.toFloat(), round, round, paint)
      paint.color = color
      canvas.drawRoundRect(l, t, r, b, round, round, paint)
      paint.style = Paint.Style.STROKE
      paint.strokeWidth = line
      paint.color = INK
      canvas.drawRoundRect(l, t, r, b, round, round, paint)
    }

    override fun setAlpha(alpha: Int) = Unit
    override fun setColorFilter(filter: ColorFilter?) = Unit
    @Deprecated("Deprecated in Java")
    override fun getOpacity() = PixelFormat.TRANSLUCENT
  }

  companion object {
    /** In dp, with the edge under it. */
    const val HEIGHT = 56
    /** In dp: as wide as it gets, while listening. */
    const val OPEN = 250
    const val AUTO = "auto"
    private const val DROP = 3
    private const val ROUND = 99f
  }
}
