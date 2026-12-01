/* AZ / EN switch for the Statistics Lab site. The page is written in English; Azerbaijani swaps the interface text in
   place (text nodes and placeholder/title/aria-label), also for parts drawn later by the scripts. Data-science terms
   (feature, histogram, boxplot, z-score, IQR, skewness, missing values, outliers, …) stay in English on purpose.
   Data values, code cells and outputs are never touched. The choice is remembered in this browser. */
(function () {
  'use strict';
  var AZ = {
    // top menu
    'Create report': 'Hesabat yarat', 'Report': 'Hesabat', 'Data': 'Data', 'Lab': 'Lab', 'Quality': 'Keyfiyyət',
    'Sessions': 'Sessiyalar', 'Available now': 'İndi açıqdır',
    'Session 1': 'Sessiya 1', 'Session 2': 'Sessiya 2', 'Session 3': 'Sessiya 3', 'Session 4': 'Sessiya 4',
    'Session 5': 'Sessiya 5', 'Session 6': 'Sessiya 6',
    '🔒 From 5 Dec': '🔒 5 dekabrdan', '🔒 From 12 Dec': '🔒 12 dekabrdan', '🔒 From 19 Dec': '🔒 19 dekabrdan',
    '🔒 From 26 Dec': '🔒 26 dekabrdan', '🔒 From 2 Jan': '🔒 2 yanvardan',
    // hero
    'Data:': 'Data:', 'describe it': 'bir kliklə', 'in one click': 'təsvir edin',
    'Three steps': 'Üç addım', 'Load data': 'Datanı yüklə', 'Upload a file or use the HR sample': 'Fayl yükləyin və ya HR nümunəsindən istifadə edin',
    'Describe': 'Təsvir et', 'Numbers, frequencies and charts': 'Rəqəmlər, frequencies və chart-lar',
    'Use it': 'İstifadə et', 'Open in Colab or export a PDF': 'Colab-da açın və ya PDF kimi export edin',
    '⬆ Upload CSV / Excel': '⬆ CSV / Excel yüklə', 'or drop a file here': 'və ya faylı bura atın',
    'CURRENT DATA': 'CARİ DATA', 'Use HR sample data': 'HR nümunə datasından istifadə et', 'Show full data ⤢': 'Bütün datanı göstər ⤢',
    'YOUR DATA AT A GLANCE': 'DATANIZA QISA BAXIŞ', 'rows': 'sətir', 'columns': 'sütun', 'numerical': 'numerical',
    'missing values': 'missing values', 'Using the HR sample data.': 'HR nümunə datası istifadə olunur.',
    'Please choose a .csv or .xlsx file.': 'Zəhmət olmasa .csv və ya .xlsx faylı seçin.',
    'Could not read this file:': 'Bu faylı oxumaq olmadı:', 'unknown error': 'naməlum xəta',
    // descriptive analytics panel
    'Select all': 'Hamısını seç', 'Clear': 'Təmizlə', 'Done': 'Hazır', 'All': 'Hamısı', 'None': 'Heç biri',
    'Search features…': 'Feature axtar…', 'Search features': 'Feature axtar', 'Chart types': 'Chart növləri',
    'Percentiles, comma separated': 'Percentiles, vergüllə ayırın', 'Percentiles (add any numbers)': 'Percentiles (istənilən rəqəmi əlavə edin)',
    'Text columns, plus number columns with 10 or fewer distinct values (marked “coded”).':
      'Mətn sütunları, həmçinin 10 və ya daha az fərqli dəyəri olan rəqəm sütunları (“coded” kimi işarələnib).',
    'Show frequencies →': 'Frequencies göstər →', 'Apply →': 'Tətbiq et →', 'Chart type': 'Chart növü',
    'Choose the features and the chart types. Only the selected combinations are drawn, for':
      'Feature-ları və chart növlərini seçin. Yalnız seçilmiş kombinasiyalar çəkilir:',
    'No numerical columns were found in': 'Numerical sütun tapılmadı:',
    'Open Features and select at least one feature.': 'Features-i açın və ən azı bir feature seçin.',
    'Select at least one chart type.': 'Ən azı bir chart növü seçin.', 'Select at least one feature.': 'Ən azı bir feature seçin.',
    'Select at least one feature and one metric.': 'Ən azı bir feature və bir metric seçin.',
    'metrics selected': 'metric seçilib', 'categorical features selected': 'categorical feature seçilib', 'features ×': 'feature ×',
    'described below': 'aşağıda təsvir olunub', 'close to symmetric': 'simmetrikə yaxın',
    'right-skewed (long tail of high values)': 'right-skewed (yüksək dəyərlərin uzun quyruğu)',
    'left-skewed (long tail of low values)': 'left-skewed (aşağı dəyərlərin uzun quyruğu)',
    'The top two categories together cover': 'İlk iki kateqoriya birlikdə əhatə edir:', '% of values.': '% dəyər.',
    'The smallest is': 'Ən kiçiyi:', 'equal to': 'bərabərdir', 'is the most stable (': 'ən stabildir (',
    'is the most asymmetric: skewness': 'ən asimmetrikdir: skewness', 'varies most relative to its average: std is': 'ortalamasına nisbətən ən çox dəyişir: std',
    '% of the mean.': '% mean-in.', 'Other (': 'Digər (',
    // Colab / export
    'Open in Colab ↗': 'Colab-da aç ↗', 'Open notebook in Colab ↗': 'Notebook-u Colab-da aç ↗', 'Add to Python Lab ⧉': 'Python Lab-a əlavə et ⧉',
    'Show code cells': 'Kod cell-lərini göstər', 'Export': 'Export', 'PDF report': 'PDF hesabat', 'Slides (16:9 PDF)': 'Slaydlar (16:9 PDF)',
    'Export ↓': 'Export ↓', 'GOOGLE COLAB · ONLY YOUR SELECTED ANALYSIS · ONE ANALYSIS PER CELL': 'GOOGLE COLAB · YALNIZ SEÇDİYİNİZ ANALİZ · HƏR CELL-DƏ BİR ANALİZ',
    'These are the cells the notebook will contain.': 'Notebook-da olacaq cell-lər bunlardır.',
    'Open these cells in Colab ↗': 'Bu cell-ləri Colab-da aç ↗', 'Download notebook ↓': 'Notebook-u yüklə ↓', 'Open in Colab': 'Colab-da aç',
    'saves this notebook, with your data inside, to your Google Drive': 'bu notebook-u datanızla birlikdə Google Drive-ınıza saxlayır',
    'Click': 'Klikləyin', 'and sign in with Google': 'və Google ilə daxil olun', 'Select a cell and press': 'Cell seçin və basın',
    'No Google Drive connected? Use': 'Google Drive qoşulmayıb? İstifadə edin:', 'Download notebook': 'Notebook-u yüklə',
    ', then in Colab choose': ', sonra Colab-da seçin:', 'File → Upload notebook': 'File → Upload notebook',
    '. The full HR teaching notebook is on': '. Tam HR tədris notebook-u buradadır:',
    'Saving to your Google Drive…': 'Google Drive-ınıza saxlanılır…', 'Saving data to your Google Drive…': 'Data Google Drive-ınıza saxlanılır…',
    'Saving notebook…': 'Notebook saxlanılır…', 'Copied ✓': 'Kopyalandı ✓', 'Select and copy': 'Seçib kopyalayın',
    'Download cancelled.': 'Yükləmə ləğv edildi.', 'Download failed.': 'Yükləmə alınmadı.', 'Preparing PDF…': 'PDF hazırlanır…',
    'Could not build the file:': 'Faylı qurmaq olmadı:',
    // full data / z-score
    'FULL DATA': 'BÜTÜN DATA', 'Search any value…': 'İstənilən dəyəri axtar…', 'Search the data': 'Datada axtar', 'Close full data': 'Bütün datanı bağla',
    'Create z-score columns': 'Z-score sütunları yarat', 'Create columns': 'Sütunları yarat', 'Remove z-score columns': 'Z-score sütunlarını sil',
    '· z = (x − mean) / std. Pick numerical features; a new column': '· z = (x − mean) / std. Numerical feature-ları seçin; yeni sütun',
    'is added to the data.': 'dataya əlavə olunur.', 'Z-score columns removed.': 'Z-score sütunları silindi.', 'z-score column': 'z-score sütunu',
    '· showing first 5,000': '· ilk 5 000 göstərilir',
    // report
    'REPORT BUILDER': 'HESABAT QURUCUSU', '← Back to the site': '← Sayta qayıt', 'Download report (PDF) ↓': 'Hesabatı yüklə (PDF) ↓',
    'Download slides (PDF) ↓': 'Slaydları yüklə (PDF) ↓', 'Clear report': 'Hesabatı təmizlə', 'Your report is empty.': 'Hesabatınız boşdur.',
    'Build it in three steps:': 'Üç addımda qurun:', 'Turn on Create report': '“Hesabat yarat”-ı aktiv edin', 'The switch in the top menu': 'Yuxarı menyudakı düymə',
    'Add analyses': 'Analizlər əlavə edin', '“+ Add to report” on any table or chart': 'İstənilən cədvəl və ya chart-da “+ Hesabata əlavə et”',
    'Download': 'Yüklə', 'PDF report or 16:9 slides': 'PDF hesabat və ya 16:9 slaydlar',
    'Turn on Create report and go to the data →': '“Hesabat yarat”-ı aktiv edib dataya keçin →',
    '+ Add to report': '+ Hesabata əlavə et', '✓ Added': '✓ Əlavə edildi', 'Reporting: on': 'Hesabat: aktiv',
    'Generate insight': 'Insight yarat', 'Regenerate insight': 'Insight-ı yenidən yarat', 'Bullet points, one per line': 'Bəndlər, hər sətirdə bir',
    'No insight generated for this analysis.': 'Bu analiz üçün insight yaradılmayıb.', 'Could not save here.': 'Burada saxlamaq olmadı.',
    'Building the report…': 'Hesabat qurulur…', 'Building the slides…': 'Slaydlar qurulur…', 'Report cleared.': 'Hesabat təmizləndi.',
    // Python Lab
    'PYTHON + CLAUDE IN CHROME': 'PYTHON + CLAUDE IN CHROME',
    'Python runs right here in your browser (pandas, NumPy, SciPy, statsmodels, scikit-learn, XGBoost, matplotlib). The data loaded in the Data workspace is ready as':
      'Python birbaşa brauzerinizdə işləyir (pandas, NumPy, SciPy, statsmodels, scikit-learn, XGBoost, matplotlib). Data bölməsində yüklənmiş data hazırdır:',
    'Python not started': 'Python başladılmayıb', '🐍 Session 1 · Python practice': '🐍 Sessiya 1 · Python təcrübəsi', 'Session 1 · Python practice': 'Sessiya 1 · Python təcrübəsi',
    'Start Python ▶': 'Python-u başlat ▶', 'Run all': 'Hamısını işlət', '+ Cell': '+ Cell', 'Download .ipynb ↓': '.ipynb yüklə ↓',
    'Start Python (≈10 s, once)': 'Python-u başladın (≈10 san, bir dəfə)', 'Run a cell with ▶ or Shift + Enter': 'Cell-i ▶ və ya Shift + Enter ilə işlədin',
    'Download the .ipynb or open it in Colab': '.ipynb-ni yükləyin və ya Colab-da açın', 'Lab notebooks': 'Lab notebook-ları',
    'Opens a new Lab tab with the Session 1 Python cells': 'Sessiya 1 Python cell-ləri ilə yeni Lab tab-ı açır',
    'Loading Python… (first time can take 20–60 s)': 'Python yüklənir… (ilk dəfə 20–60 san çəkə bilər)', 'Still loading after 90 s…': '90 san keçib, hələ yüklənir…',
    'Starting Python (engine)…': 'Python başladılır (engine)…', 'Loading pandas, NumPy, matplotlib…': 'pandas, NumPy, matplotlib yüklənir…',
    'Python ready · df loaded': 'Python hazırdır · df yükləndi', 'Python ready · df reloaded': 'Python hazırdır · df yenidən yükləndi',
    'Python could not start:': 'Python başlaya bilmədi:', 'Close tab': 'Tab-ı bağla', 'New tab': 'Yeni tab', '+ New tab': '+ Yeni tab',
    'Run cell': 'Cell-i işlət', 'Add cell below': 'Aşağıya cell əlavə et', '+ below': '+ aşağıya', 'Delete cell': 'Cell-i sil',
    'Copied. Paste it into the Claude side panel.': 'Kopyalandı. Claude yan panelinə yapışdırın.', 'Select the text and copy it.': 'Mətni seçib kopyalayın.',
    // data quality
    'DATA QUALITY': 'DATA QUALITY', 'Data quality': 'Data quality',
    'Checks run on the data loaded in the Data workspace above. Upload a file there and this part updates.':
      'Yoxlamalar yuxarıdakı Data bölməsində yüklənmiş data üzərində aparılır. Orada fayl yükləyin, bu hissə yenilənəcək.',
    'EXCLUDED FROM NUMERICAL DESCRIPTION': 'NUMERICAL TƏSVİRƏ DAXİL EDİLMƏYİB', '— constant (all = 1)': '— sabit (hamısı = 1)',
    '— constant (all = 80)': '— sabit (hamısı = 80)', '— identifier': '— identifikator', '— derived z-score of MonthlyIncome': '— MonthlyIncome-dan törədilmiş z-score',
    'Checks run on': 'Yoxlamalar aparılır:', 'columns with missing': 'sütunda missing var', 'of all cells': 'bütün cell-lərin',
    'No missing values': 'Missing values yoxdur', 'columns have missing values': 'sütunda missing values var', 'Show as table': 'Cədvəl kimi göstər',
    'Hide table': 'Cədvəli gizlət', '% missing': '% missing', 'numerical features': 'numerical feature', 'with IQR outliers': 'IQR outliers ilə',
    'with z-score outliers': 'z-score outliers ilə', 'none found': 'tapılmadı', 'have |z| > 3 values.': '|z| > 3 dəyərə malikdir.',
    'The z-score rule flags fewer points on skewed features because a long tail inflates the standard deviation.':
      'Z-score qaydası skewed feature-larda daha az nöqtə işarələyir, çünki uzun quyruq standard deviation-u böyüdür.',
    'Stacked bars of present and missing values for each column': 'Hər sütun üçün mövcud və missing dəyərlərin stacked bar-ları',
    // locked sessions
    'not available yet': 'hələ açıq deyil', 'This session’s materials open on': 'Bu sessiyanın materialları açılır:',
    '. Until then, Session 1 is available.': '. O vaxta qədər Sessiya 1 açıqdır.',
    'Saturday, 5 December 2026': '5 dekabr 2026, şənbə', 'Saturday, 12 December 2026': '12 dekabr 2026, şənbə',
    'Saturday, 19 December 2026': '19 dekabr 2026, şənbə', 'Saturday, 26 December 2026': '26 dekabr 2026, şənbə',
    'Saturday, 2 January 2027': '2 yanvar 2027, şənbə', 'December 2026': 'Dekabr 2026', 'January 2027': 'Yanvar 2027', 'Saturday': 'Şənbə',
    'Go to Session 1 →': 'Sessiya 1-ə keç →', 'Practise in Python Lab': 'Python Lab-da məşq et',
    'Session 2 · Data Science Academy · Statistics and Machine Learning class': 'Sessiya 2 · Data Science Academy · Statistics and Machine Learning dərsi',
    'Session 3 · Data Science Academy · Statistics and Machine Learning class': 'Sessiya 3 · Data Science Academy · Statistics and Machine Learning dərsi',
    'Session 4 · Data Science Academy · Statistics and Machine Learning class': 'Sessiya 4 · Data Science Academy · Statistics and Machine Learning dərsi',
    'Session 5 · Data Science Academy · Statistics and Machine Learning class': 'Sessiya 5 · Data Science Academy · Statistics and Machine Learning dərsi',
    'Session 6 · Data Science Academy · Statistics and Machine Learning class': 'Sessiya 6 · Data Science Academy · Statistics and Machine Learning dərsi',
    '1 Session · Data Science Academy · Statistics and Machine Learning class': 'Sessiya 1 · Data Science Academy · Statistics and Machine Learning dərsi',
    'HR Analytics · Descriptive statistics report': 'HR Analytics · Descriptive statistics hesabatı',
    // Claude assistant messages
    'The Claude assistant is not connected on this site yet.': 'Claude assistenti bu saytda hələ qoşulmayıb.',
    'Claude is not allowed for this page. Allow it when claude.ai asks, then try again.': 'Bu səhifə üçün Claude-a icazə verilməyib. claude.ai soruşanda icazə verin və yenidən cəhd edin.',
    'Too many requests or your usage limit was reached. Please wait and try again.': 'Həddindən çox sorğu və ya istifadə limitinə çatılıb. Bir az gözləyib yenidən cəhd edin.',
    'Claude is not available for this account.': 'Claude bu hesab üçün əlçatan deyil.', 'Please sign in to claude.ai again.': 'claude.ai-yə yenidən daxil olun.',
    'Claude declined this request. Try asking differently.': 'Claude bu sorğunu rədd etdi. Başqa cür soruşun.',
    'The conversation is too long. Click New chat.': 'Söhbət çox uzundur. New chat-a klikləyin.', 'The answer was cut short.': 'Cavab yarımçıq kəsildi.',
    'Claude is setting the site’s descriptive analytics…': 'Claude saytın descriptive analytics-ini qurur…',
    'Claude is showing frequencies on the site…': 'Claude saytda frequencies göstərir…'
  };
  var KEY = 'lab_lang', ATTRS = ['placeholder', 'title', 'aria-label'];
  var SKIP = 'script,style,textarea,pre,code,svg,table td,.cm-editor,.lcell,.lout,[data-noi18n]';
  var orig = new WeakMap(), lang = 'en';
  try { lang = localStorage.getItem(KEY) === 'az' ? 'az' : 'en'; } catch (e) { /* storage off */ }

  function skip(el) { return !el || (el.closest && el.closest(SKIP)); }
  function tr(s) {
    var k = s.trim();
    if (!k) return null;
    var v = AZ[k] || AZ[k.replace(/&amp;/g, '&')];
    if (!v) return null;
    return s.replace(k, v);
  }
  function textNode(n) {
    if (skip(n.parentElement)) return;
    var o = orig.get(n);
    if (lang === 'en') { if (o != null && n.nodeValue !== o) n.nodeValue = o; return; }
    var src = o != null && n.nodeValue === o.az ? o.en : n.nodeValue;
    var t = tr(src);
    if (t != null && t !== n.nodeValue) { orig.set(n, { en: src, az: t }); n.nodeValue = t; }
  }
  function attrs(el) {
    if (skip(el)) return;
    ATTRS.forEach(function (a) {
      if (!el.hasAttribute(a)) return;
      var d = 'data-i18n-' + a, en = el.getAttribute(d), cur = el.getAttribute(a);
      if (lang === 'en') { if (en != null) { el.setAttribute(a, en); el.removeAttribute(d); } return; }
      var base = en != null ? en : cur, t = tr(base);
      if (t != null) { if (en == null) el.setAttribute(d, base); if (cur !== t) el.setAttribute(a, t); }
    });
  }
  function walk(root) {
    if (root.nodeType === 3) { textNode(root); return; }
    if (root.nodeType !== 1 || skip(root)) return;
    attrs(root);
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT), n;
    while ((n = w.nextNode())) { if (n.nodeType === 3) textNode(n); else attrs(n); }
  }
  // restore English: the WeakMap keeps the original of each changed text node
  function restore(root) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) { var o = orig.get(n); if (o && n.nodeValue === o.az) n.nodeValue = o.en; }
    [].forEach.call(root.querySelectorAll('[data-i18n-placeholder],[data-i18n-title],[data-i18n-aria-label]'), attrs);
  }
  var busy = false;
  var mo = new MutationObserver(function (ms) {
    if (busy || lang === 'en') return;
    busy = true;
    try { ms.forEach(function (m) { if (m.type === 'characterData') textNode(m.target); else [].forEach.call(m.addedNodes, walk); }); }
    finally { busy = false; }
  });
  function set(l) {
    lang = l;
    try { localStorage.setItem(KEY, l); } catch (e) { /* storage off */ }
    document.documentElement.lang = l;
    busy = true;
    try { if (l === 'az') walk(document.body); else restore(document.body); } finally { busy = false; }
    [].forEach.call(document.querySelectorAll('.lng button'), function (b) {
      var on = b.getAttribute('data-l') === l; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function mount() {
    var links = document.querySelector('nav.top .links');
    if (links && !document.querySelector('.lng')) {
      var g = document.createElement('div');
      g.className = 'lng'; g.setAttribute('role', 'group'); g.setAttribute('aria-label', 'Language / Dil'); g.setAttribute('data-noi18n', '');
      g.innerHTML = "<button type='button' data-l='az' lang='az' title='Azərbaycan dili'>AZ</button><button type='button' data-l='en' lang='en' title='English'>EN</button>";
      g.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) set(b.getAttribute('data-l')); });
      links.appendChild(g);
      var st = document.createElement('style');
      st.textContent = ".lng{display:inline-flex;margin-left:12px;border:1px solid rgba(255,255,255,.45);border-radius:999px;overflow:hidden;flex:none}" +
        ".lng button{all:unset;cursor:pointer;font:700 12px/1 inherit;letter-spacing:.06em;padding:8px 11px;color:#fff;min-width:22px;text-align:center}" +
        ".lng button.on{background:var(--y,#f5b800);color:var(--deep,#1b192d)}.lng button:focus-visible{outline:2px solid #fff;outline-offset:-3px}";
      document.head.appendChild(st);
    }
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    set(lang);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  window.LAB_I18N = { set: set, get: function () { return lang; } };
})();
