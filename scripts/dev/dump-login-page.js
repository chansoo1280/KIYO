(function dumpLoginPage() {
  const info = {
    url: location.href,
    title: document.title,
    domain: location.hostname,
    webDomain: location.hostname,
    timestamp: new Date().toISOString(),
  };

  const inputs = Array.from(document.querySelectorAll('input')).map((el) => ({
    type: el.type,
    name: el.name,
    id: el.id,
    className: el.className,
    autocomplete: el.autocomplete,
    placeholder: el.placeholder,
    value: el.value,
    required: el.required,
    hidden: el.hidden || el.type === 'hidden',
    ariaLabel: el.getAttribute('aria-label'),
    ariaLabelledBy: el.getAttribute('aria-labelledby'),
  }));

  const forms = Array.from(document.forms).map((f) => ({
    id: f.id,
    name: f.name,
    action: f.action,
    method: f.method,
    autocomplete: f.autocomplete,
  }));

  const outerHTML = document.documentElement.outerHTML;

  const summary = {
    info,
    forms,
    inputCount: inputs.length,
    visibleInputs: inputs.filter((i) => !i.hidden),
    autofillCandidates: inputs.filter((i) =>
      i.autocomplete &&
      ['username', 'email', 'current-password', 'new-password', 'one-time-code'].some(
        (kw) => i.autocomplete.includes(kw)
      )
    ),
    inputs,
  };

  console.group('🔍 KIYO Login Page Dump');
  console.log('📋 Summary:', summary);
  console.log('📄 Full HTML (' + outerHTML.length + ' chars):', outerHTML);
  console.groupEnd();

  if (navigator.clipboard) {
    navigator.clipboard.writeText(outerHTML).then(
      () => console.log('✅ outerHTML 복사됨 (전체 HTML)'),
      (err) => console.warn('❌ 클립보드 복사 실패:', err)
    );
  } else {
    const ta = document.createElement('textarea');
    ta.value = outerHTML;
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      console.log('✅ outerHTML 복사됨 (fallback)');
    } catch (e) {
      console.warn('❌ 복사 실패. 콘솔에서 직접 복사하세요');
    }
    document.body.removeChild(ta);
  }

  return summary;
})();
