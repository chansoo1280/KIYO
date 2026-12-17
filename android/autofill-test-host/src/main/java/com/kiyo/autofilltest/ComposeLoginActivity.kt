package com.kiyo.autofilltest

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.text.BasicSecureTextField
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

class ComposeLoginActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { LoginScreen() }
    }
}

@Composable
private fun LoginScreen() {
    val idState = rememberTextFieldState()
    val passwordState = rememberTextFieldState()
    val fieldModifier = Modifier
        .fillMaxWidth()
        .border(1.dp, Color.Gray)
        .padding(12.dp)
    val fieldText = TextStyle(color = Color.Black, fontSize = 18.sp)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.White)
            .safeDrawingPadding()
            .padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        BasicText("로그인", style = TextStyle(color = Color.Black, fontSize = 24.sp))
        Spacer(Modifier.height(16.dp))
        BasicText("아이디", style = TextStyle(color = Color.DarkGray))
        BasicTextField(
            state = idState,
            modifier = fieldModifier,
            textStyle = fieldText,
            lineLimits = TextFieldLineLimits.SingleLine,
        )
        BasicText("비밀번호", style = TextStyle(color = Color.DarkGray))
        BasicSecureTextField(
            state = passwordState,
            modifier = fieldModifier.semantics { contentType = ContentType.Password },
            textStyle = fieldText,
        )
        Spacer(Modifier.height(16.dp))
        BasicText(
            "로그인",
            modifier = Modifier
                .fillMaxWidth()
                .background(Color(0xFF6C5CE7))
                .padding(14.dp),
            style = TextStyle(color = Color.White, fontSize = 18.sp),
        )
    }
}
