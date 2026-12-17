package com.kiyo.autofilltest

import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView

class ChatScreenActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.BOTTOM
            setPadding(32, 96, 32, 96)
            setBackgroundColor(Color.parseColor("#1A1A2E"))
        }

        val title = TextView(this).apply {
            text = "Chat"
            textSize = 20f
            setTextColor(Color.WHITE)
        }

        val progress = ProgressBar(this).apply {
            id = R.id.guide_progress
        }

        val input = EditText(this).apply {
            id = R.id.guide_prompt_input
            hint = "메시지를 입력하세요"
            inputType = InputType.TYPE_CLASS_TEXT or
                InputType.TYPE_TEXT_FLAG_MULTI_LINE or
                InputType.TYPE_TEXT_FLAG_CAP_SENTENCES or
                InputType.TYPE_TEXT_FLAG_AUTO_CORRECT
            importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_AUTO
            setTextColor(Color.WHITE)
            setHintTextColor(Color.parseColor("#888888"))
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
        }

        val buttons = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            addView(Button(this@ChatScreenActivity).apply { id = R.id.guide_attach_button; text = "+" })
            addView(Button(this@ChatScreenActivity).apply { id = R.id.side_send_button; text = "Send" })
        }

        root.addView(title)
        root.addView(progress)
        root.addView(input)
        root.addView(buttons)
        setContentView(root)
    }
}
