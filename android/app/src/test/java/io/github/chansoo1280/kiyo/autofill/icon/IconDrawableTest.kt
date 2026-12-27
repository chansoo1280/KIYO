package io.github.chansoo1280.kiyo.autofill.icon

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class IconDrawableTest {

    @Test
    fun `every site icon path has a color so it is not drawn transparent`() {
        val mapper = File("src/main/java/io/github/chansoo1280/kiyo/autofill/icon/IconResourceMapper.kt").readText()
        val names = Regex("""R\.drawable\.(\w+)""").findAll(mapper).map { it.groupValues[1] }.toSet()
        assertTrue(names.size > 10)

        val colorless = names.filter { name ->
            val xml = File("src/main/res/drawable/$name.xml").readText()
            Regex("<path[^>]*>").findAll(xml).any { "android:fillColor" !in it.value }
        }

        assertEquals(emptyList<String>(), colorless)
    }
}
