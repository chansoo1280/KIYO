package io.github.chansoo1280.kiyo.autofill.save

import android.content.Context
import android.content.pm.PackageManager
import android.os.Process

// 참고: docs/specs/017-autofill-save-request/spec.md FR-002
object SystemScreens {

    private const val UIDS_PER_USER = 100_000

    fun isSystem(context: Context, packageName: String): Boolean = try {
        val uid = context.packageManager.getApplicationInfo(packageName, 0).uid
        uid % UIDS_PER_USER == Process.SYSTEM_UID
    } catch (e: PackageManager.NameNotFoundException) {
        true
    }
}
