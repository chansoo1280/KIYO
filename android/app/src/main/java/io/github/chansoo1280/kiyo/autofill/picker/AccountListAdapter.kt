package io.github.chansoo1280.kiyo.autofill.picker

import android.content.Context
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ArrayAdapter
import android.widget.ImageView
import android.widget.TextView
import io.github.chansoo1280.kiyo.R
import io.github.chansoo1280.kiyo.autofill.icon.IconResourceMapper
import io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository.AutofillAccount

class AccountListAdapter(context: Context, accounts: List<AutofillAccount>) :
    ArrayAdapter<AutofillAccount>(context, R.layout.autofill_picker_item, accounts) {

    override fun getView(position: Int, convertView: View?, parent: ViewGroup): View {
        val view = convertView
            ?: LayoutInflater.from(context).inflate(R.layout.autofill_picker_item, parent, false)
        val account = getItem(position) ?: return view
        val title = account.title?.takeIf(String::isNotBlank) ?: account.appName
        view.findViewById<ImageView>(R.id.iv_picker_icon)
            .setImageResource(IconResourceMapper.getSiteIconResource(account))
        view.findViewById<TextView>(R.id.tv_picker_title).apply {
            text = title
            visibility = if (title.isNullOrBlank()) View.GONE else View.VISIBLE
        }
        view.findViewById<TextView>(R.id.tv_picker_username).text = account.username
        return view
    }
}
