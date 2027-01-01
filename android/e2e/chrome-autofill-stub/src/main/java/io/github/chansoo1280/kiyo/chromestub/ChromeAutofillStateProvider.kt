package io.github.chansoo1280.kiyo.chromestub

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.content.SharedPreferences
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.os.Bundle

class ChromeAutofillStateProvider : ContentProvider() {

    private val preferences: SharedPreferences
        get() = requireNotNull(context).getSharedPreferences("state", Context.MODE_PRIVATE)

    override fun onCreate(): Boolean = true

    override fun call(method: String, arg: String?, extras: Bundle?): Bundle {
        require(method == "set" && (arg == "on" || arg == "off")) { "Use --method set --arg on|off" }
        check(preferences.edit().putBoolean("on", arg == "on").commit())
        return Bundle().apply { putString("state", arg) }
    }

    override fun query(
        uri: Uri,
        projection: Array<out String>?,
        selection: String?,
        selectionArgs: Array<out String>?,
        sortOrder: String?,
    ): Cursor = MatrixCursor(arrayOf("autofill_third_party_state")).apply {
        addRow(arrayOf(if (preferences.getBoolean("on", false)) 1 else 0))
    }

    override fun getType(uri: Uri): String? = null

    override fun insert(uri: Uri, values: ContentValues?): Uri? = null

    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = 0

    override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?): Int = 0
}
