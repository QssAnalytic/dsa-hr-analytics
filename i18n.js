/* AZ / EN switch for the Statistics Lab site. The page is written in English; Azerbaijani swaps the interface text in
   place (text nodes and placeholder/title/aria-label), also for parts drawn later by the scripts. Everything the
   student reads is translated, statistics terms included (owner, 01.12.2026). Column names, data values, code cells
   and Python output are never touched. The choice is remembered in this browser. */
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
    'Describe': 'Təsvir et', 'Numbers, frequencies and charts': 'Rəqəmlər, tezliklər və qrafiklər',
    'Use it': 'İstifadə et', 'Open in Colab or export a PDF': 'Colab-da açın və ya PDF kimi ixrac edin',
    '⬆ Upload CSV / Excel': '⬆ CSV / Excel yüklə', 'or drop a file here': 'və ya faylı bura atın',
    'CURRENT DATA': 'CARİ DATA', 'Use HR sample data': 'HR nümunə datasından istifadə et', 'Show full data ⤢': 'Bütün datanı göstər ⤢',
    'YOUR DATA AT A GLANCE': 'DATANIZA QISA BAXIŞ', 'rows': 'sətir', 'columns': 'sütun', 'numerical': 'rəqəmsal',
    'missing values': 'çatışmayan dəyər', 'Using the HR sample data.': 'HR nümunə datası istifadə olunur.', 'Lower bound': 'Aşağı sərhəd', 'Upper bound': 'Yuxarı sərhəd', 'type your own': 'özünüz yazın', 'Calculated by the rule above. Type a number to set your own constant bound.': 'Yuxarıdakı qaydaya görə hesablanıb. Öz sabit sərhədinizi qoymaq üçün rəqəm yazın.', 'Your own constant bounds. Leave one empty for no limit on that side.': 'Öz sabit sərhədləriniz. Bir tərəfdə limit istəmirsinizsə, boş saxlayın.',
    'Please choose a .csv or .xlsx file.': 'Zəhmət olmasa .csv və ya .xlsx faylı seçin.',
    'Could not read this file:': 'Bu faylı oxumaq olmadı:', 'unknown error': 'naməlum xəta',
    // descriptive analytics panel
    'Select all': 'Hamısını seç', 'Clear': 'Təmizlə', 'Done': 'Hazır', 'All': 'Hamısı', 'None': 'Heç biri',
    'Search features…': 'Dəyişən axtar…', 'Search features': 'Dəyişən axtar', 'Chart types': 'Qrafik növləri',
    'Percentiles, comma separated': 'Persentillər, vergüllə ayırın', 'Percentiles (add any numbers)': 'Persentillər (istənilən rəqəmi əlavə edin)',
    'Text columns, plus number columns with 10 or fewer distinct values (marked “coded”).':
      'Mətn sütunları, həmçinin 10 və ya daha az fərqli dəyəri olan rəqəm sütunları (“kodlaşdırılmış” kimi işarələnib).',
    'Show frequencies →': 'Tezlikləri göstər →', 'Apply →': 'Tətbiq et →', 'Chart type': 'Qrafik növü',
    'Choose the features and the chart types. Only the selected combinations are drawn, for':
      'Dəyişənləri və qrafik növlərini seçin. Yalnız seçilmiş kombinasiyalar çəkilir:',
    'No numerical columns were found in': 'Rəqəmsal sütun tapılmadı:',
    'Open Features and select at least one feature.': 'Dəyişənlər menyusunu açın və ən azı bir dəyişən seçin.',
    'Select at least one chart type.': 'Ən azı bir qrafik növü seçin.', 'Select at least one feature.': 'Ən azı bir dəyişən seçin.',
    'Select at least one feature and one metric.': 'Ən azı bir dəyişən və bir göstərici seçin.',
    'metrics selected': 'göstərici seçilib', 'categorical features selected': 'kateqorial dəyişən seçilib', 'features ×': 'dəyişən ×',
    'described below': 'aşağıda təsvir olunub', 'close to symmetric': 'simmetrikə yaxın',
    'sağa asimmetrik (yüksək dəyərlərin uzun quyruğu)': 'sağa asimmetrik (yüksək dəyərlərin uzun quyruğu)',
    'left-skewed (long tail of low values)': 'sola asimmetrik (aşağı dəyərlərin uzun quyruğu)',
    'The top two categories together cover': 'İlk iki kateqoriya birlikdə əhatə edir:', '% of values.': '% dəyər.',
    'The smallest is': 'Ən kiçiyi:', 'equal to': 'bərabərdir', 'is the most stable (': 'ən stabildir (',
    'is the most asymmetric: skewness': 'ən asimmetrikdir: asimmetriya', 'varies most relative to its average: std is': 'ortasına nisbətən ən çox dəyişir: standart kənarlaşma',
    '% of the mean.': '% ortanın.', 'Other (': 'Digər (',
    // Colab / export
    'Open in Colab ↗': 'Colab-da aç ↗', 'Open notebook in Colab ↗': 'Notebook-u Colab-da aç ↗', 'Add to Python Lab ⧉': 'Python Lab-a əlavə et ⧉',
    'Show code cells': 'Kod xanalarını göstər', 'Export': 'İxrac', 'PDF report': 'PDF hesabat', 'Slides (16:9 PDF)': 'Slaydlar (16:9 PDF)',
    'Export ↓': 'İxrac ↓', 'GOOGLE COLAB · ONLY YOUR SELECTED ANALYSIS · ONE ANALYSIS PER CELL': 'GOOGLE COLAB · YALNIZ SEÇDİYİNİZ ANALİZ · HƏR XANADA BİR ANALİZ',
    'These are the cells the notebook will contain.': 'Notebook-da olacaq xanalar bunlardır.',
    'Open these cells in Colab ↗': 'Bu xanaları Colab-da aç ↗', 'Download notebook ↓': 'Notebook-u yüklə ↓', 'Open in Colab': 'Colab-da aç',
    'saves this notebook, with your data inside, to your Google Drive': 'bu notebook-u datanızla birlikdə Google Drive-ınıza saxlayır',
    'Click': 'Klikləyin', 'and sign in with Google': 'və Google ilə daxil olun', 'Select a cell and press': 'Xana seçin və basın',
    'No Google Drive connected? Use': 'Google Drive qoşulmayıb? İstifadə edin:', 'Download notebook': 'Notebook-u yüklə',
    ', then in Colab choose': ', sonra Colab-da seçin:', 'File → Upload notebook': 'File → Upload notebook',
    '. The full HR teaching notebook is on': '. Tam HR tədris notebook-u buradadır:',
    'Saving to your Google Drive…': 'Google Drive-ınıza saxlanılır…', 'Saving data to your Google Drive…': 'Data Google Drive-ınıza saxlanılır…',
    'Saving notebook…': 'Notebook saxlanılır…', 'Copied ✓': 'Kopyalandı ✓', 'Select and copy': 'Seçib kopyalayın',
    'Download cancelled.': 'Yükləmə ləğv edildi.', 'Download failed.': 'Yükləmə alınmadı.', 'Preparing PDF…': 'PDF hazırlanır…',
    'Could not build the file:': 'Faylı qurmaq olmadı:',
    // full data / z-score
    'FULL DATA': 'BÜTÜN DATA', 'Search any value…': 'İstənilən dəyəri axtar…', 'Search the data': 'Datada axtar', 'Close full data': 'Bütün datanı bağla',
    'Create z-score columns': 'Z-score sütunlarını yarat', 'Create columns': 'Sütunları yarat', 'Remove z-score columns': 'Z-score sütunlarını sil',
    '· z = (x − mean) / std. Pick numerical features; a new column': '· z = (x − orta) / standart kənarlaşma. Rəqəmsal dəyişənləri seçin; yeni sütun',
    'is added to the data.': 'dataya əlavə olunur.', 'Z-score columns removed.': 'Z-score sütunları silindi.', 'z-score column': 'z-score sütunu',
    '· showing first 5,000': '· ilk 5 000 göstərilir',
    // report
    'REPORT BUILDER': 'HESABAT QURUCUSU', '← Back to the site': '← Sayta qayıt', 'Download report (PDF) ↓': 'Hesabatı yüklə (PDF) ↓',
    'Download slides (PDF) ↓': 'Slaydları yüklə (PDF) ↓', 'Clear report': 'Hesabatı təmizlə', 'Your report is empty.': 'Hesabatınız boşdur.',
    'Build it in three steps:': 'Üç addımda qurun:', 'Turn on Create report': '“Hesabat yarat”-ı aktiv edin', 'The switch in the top menu': 'Yuxarı menyudakı düymə',
    'Add analyses': 'Analizlər əlavə edin', '“+ Add to report” on any table or chart': 'İstənilən cədvəl və ya qrafikdə “+ Hesabata əlavə et”',
    'Download': 'Yüklə', 'PDF report or 16:9 slides': 'PDF hesabat və ya 16:9 slaydlar',
    'Turn on Create report and go to the data →': '“Hesabat yarat”-ı aktiv edib dataya keçin →',
    '+ Add to report': '+ Hesabata əlavə et', '✓ Added': '✓ Əlavə edildi', 'Reporting: on': 'Hesabat: aktiv',
    'Generate insight': 'Şərh yarat', 'Regenerate insight': 'Şərhi yenidən yarat', 'Bullet points, one per line': 'Bəndlər, hər sətirdə bir',
    'No insight generated for this analysis.': 'Bu analiz üçün şərh yaradılmayıb.', 'Could not save here.': 'Burada saxlamaq olmadı.',
    'Building the report…': 'Hesabat qurulur…', 'Building the slides…': 'Slaydlar qurulur…', 'Report cleared.': 'Hesabat təmizləndi.',
    // Python Lab
    'PYTHON + CLAUDE IN CHROME': 'PYTHON + CLAUDE IN CHROME',
    'Python runs right here in your browser (pandas, NumPy, SciPy, statsmodels, scikit-learn, XGBoost, matplotlib). The data loaded in the Data workspace is ready as':
      'Python birbaşa brauzerinizdə işləyir (pandas, NumPy, SciPy, statsmodels, scikit-learn, XGBoost, matplotlib). Data bölməsində yüklənmiş data hazırdır:',
    'Python not started': 'Python başladılmayıb', '🐍 Session 1 · Python practice': '🐍 Sessiya 1 · Python təcrübəsi', 'Session 1 · Python practice': 'Sessiya 1 · Python təcrübəsi',
    'Start Python ▶': 'Python-u başlat ▶', 'Run all': 'Hamısını işlət', '+ Cell': '+ Xana', 'Download .ipynb ↓': '.ipynb yüklə ↓',
    'Start Python (≈10 s, once)': 'Python-u başladın (≈10 san, bir dəfə)', 'Run a cell with ▶ or Shift + Enter': 'Xananı ▶ və ya Shift + Enter ilə işlədin',
    'Download the .ipynb or open it in Colab': '.ipynb-ni yükləyin və ya Colab-da açın', 'Lab notebooks': 'Lab notebook-ları',
    'Opens a new Lab tab with the Session 1 Python cells': 'Sessiya 1 Python xanaları ilə yeni Lab vərəqi açır',
    'Loading Python… (first time can take 20–60 s)': 'Python yüklənir… (ilk dəfə 20–60 san çəkə bilər)', 'Still loading after 90 s…': '90 san keçib, hələ yüklənir…',
    'Starting Python (engine)…': 'Python başladılır (engine)…', 'Loading pandas, NumPy, matplotlib…': 'pandas, NumPy, matplotlib yüklənir…',
    'Python ready · df loaded': 'Python hazırdır · df yükləndi', 'Python ready · df reloaded': 'Python hazırdır · df yenidən yükləndi',
    'Python could not start:': 'Python başlaya bilmədi:', 'Close tab': 'Vərəqi bağla', 'New tab': 'Yeni vərəq', '+ New tab': '+ Yeni vərəq',
    'Run cell': 'Xananı işlət', 'Add cell below': 'Aşağıya xana əlavə et', '+ below': '+ aşağıya', 'Delete cell': 'Xananı sil',
    'Copied. Paste it into the Claude side panel.': 'Kopyalandı. Claude yan panelinə yapışdırın.', 'Select the text and copy it.': 'Mətni seçib kopyalayın.',
    // data quality
    'DATA QUALITY': 'DATA KEYFİYYƏTİ', 'Data quality': 'Data keyfiyyəti',
    'Checks run on the data loaded in the Data workspace above. Upload a file there and this part updates.':
      'Yoxlamalar yuxarıdakı Data bölməsində yüklənmiş data üzərində aparılır. Orada fayl yükləyin, bu hissə yenilənəcək.',
    'EXCLUDED FROM NUMERICAL DESCRIPTION': 'RƏQƏMSAL TƏSVİRƏ DAXİL EDİLMƏYİB', '— constant (all = 1)': '— sabit (hamısı = 1)',
    '— constant (all = 80)': '— sabit (hamısı = 80)', '— identifier': '— identifikator', '— derived z-score of MonthlyIncome': '— MonthlyIncome-dan törədilmiş z-score',
    'Checks run on': 'Yoxlamalar aparılır:', 'columns with missing': 'sütunda çatışmayan dəyər var', 'of all cells': 'bütün xanaların',
    'No missing values': 'Çatışmayan dəyər yoxdur', 'columns have missing values': 'sütunda çatışmayan dəyər var', 'Show as table': 'Cədvəl kimi göstər',
    'Hide table': 'Cədvəli gizlət', '% missing': '% çatışmayan', 'numerical features': 'rəqəmsal dəyişən', 'with IQR outliers': 'IQR üzrə kənar dəyərli',
    'with z-score outliers': 'z-score üzrə kənar dəyərli', 'none found': 'tapılmadı', 'have |z| > 3 values.': '|z| > 3 dəyərə malikdir.',
    'The z-score rule flags fewer points on skewed features because a long tail inflates the standard deviation.':
      'Z-score qaydası asimmetrik dəyişənlərdə daha az nöqtə işarələyir, çünki uzun quyruq standart kənarlaşmanı böyüdür.',
    'Stacked bars of present and missing values for each column': 'Hər sütun üçün mövcud və çatışmayan dəyərlərin yığılmış sütunları',

    // statistics terms and labels (translated on request)
    'Statistics & Machine Learning': 'Statistika və Maşın Öyrənməsi', '· Statistics & Machine Learning': '· Statistika və Maşın Öyrənməsi',
    'Descriptive analytics': 'Təsviri analitika', 'Descriptive statistics': 'Təsviri statistika', 'Feature types': 'Dəyişən növləri',
    'Continuous': 'Fasiləsiz', 'Categorical': 'Kateqorial', 'Numerical': 'Rəqəmsal', 'Charts': 'Qrafiklər', 'Features': 'Dəyişənlər',
    'Histogram': 'Histoqram', 'Histogram + normal curve': 'Histoqram + normal əyri', 'Boxplot': 'Qutu qrafiki (boxplot)',
    'Density (KDE)': 'Sıxlıq (KDE)', 'Q–Q plot': 'Q–Q qrafiki', 'Skewness & kurtosis': 'Asimmetriya və ekstses',
    'Skewness &amp; kurtosis': 'Asimmetriya və ekstses', 'Outliers: IQR vs z-score': 'Kənar dəyərlər: IQR və z-score',
    '1 · FEATURES': '1 · DƏYİŞƏNLƏR', '2 · METRICS': '2 · GÖSTƏRİCİLƏR', 'CATEGORICAL FEATURES': 'KATEQORİAL DƏYİŞƏNLƏR',
    'Missing values': 'Çatışmayan dəyərlər', 'Outliers': 'Kənar dəyərlər', 'Missing': 'Çatışmayan', 'Missing %': 'Çatışmayan %',
    'Count': 'Say', 'Mean': 'Orta', 'Median': 'Median', 'Mode': 'Moda', 'Min': 'Min', 'Max': 'Maks', 'Range': 'Diapazon',
    'Variance': 'Dispersiya', 'Std deviation': 'Std. kənarlaşma', 'Std': 'Standart kənarlaşma', 'Skewness': 'Asimmetriya',
    'Kurtosis': 'Ekstses', 'Excess kurtosis': 'Artıq ekstses', 'IQR': 'IQR', 'Q1': 'Q1', 'Q3': 'Q3', 'Sum': 'Cəm',
    'Feature': 'Dəyişən', 'Value': 'Dəyər', 'Frequency': 'Tezlik', 'Percent': 'Faiz', 'Share': 'Pay', 'Cumulative %': 'Kumulyativ %',
    'Frequencies': 'Tezliklər', 'Frequency table': 'Tezlik cədvəli', 'Summary table': 'Xülasə cədvəli',
    'Bar': 'Sütun', 'Pie': 'Dairəvi', 'Donut': 'Halqa', 'Bar chart': 'Sütunlu qrafik', 'Pie chart': 'Dairəvi qrafik', 'Donut chart': 'Halqa qrafiki',
    'Present': 'Mövcud', 'Column': 'Sütun', 'Rows': 'Sətirlər', 'Columns': 'Sütunlar', 'Type': 'Növ', 'Unique': 'Unikal',
    'IQR outliers': 'IQR kənar dəyərləri', 'z-score outliers': 'z-score kənar dəyərləri', 'Z-score method': 'Z-score metodu',
    'IQR rule (beyond 1.5 × IQR)': 'IQR qaydası (1.5 × IQR-dən kənar)', 'z-score rule (|z| > 3)': 'z-score qaydası (|z| > 3)',
    'below Q1 − 1.5·IQR or above Q3 + 1.5·IQR': 'Q1 − 1.5·IQR-dən aşağı və ya Q3 + 1.5·IQR-dən yuxarı',
    'Skewness and excess kurtosis by feature': 'Dəyişənlər üzrə asimmetriya və artıq ekstses',
    'Outliers per feature by the IQR rule and the z-score rule': 'IQR və z-score qaydalarına görə hər dəyişəndə kənar dəyərlər',
    '(|value| > 1 highlighted)': '(|dəyər| > 1 vurğulanıb)', '✓ Normal': '✓ Normal', '✕ Not normal': '✕ Normal deyil',
    'theoretical z': 'nəzəri z', 'sample z': 'nümunə z', 'Shapiro–Wilk p': 'Shapiro–Wilk p',
    'No missing values: every statistic uses all rows.': 'Çatışmayan dəyər yoxdur: hər statistika bütün sətirlərdən hesablanır.',
    'dark bars = counts · yellow = mean · blue dashed = median': 'tünd sütunlar = say · sarı = orta · mavi qırıq xətt = median',
    'EmployeeCount': 'EmployeeCount', 'Opens in': 'Açılmasına', 'days': 'gün', 'day': 'gün', 'hours': 'saat', 'minutes': 'dəqiqə',
    'Delete': 'Sil', 'Z-score ƒ': 'Z-score ƒ', 'CSV ↓': 'CSV ↓', 'Excel ↓': 'Excel ↓', 'GitHub': 'GitHub', 'df': 'df',
    'HR_Analytics_data.csv (sample)': 'HR_Analytics_data.csv (nümunə)', '(HR sample)': '(HR nümunəsi)', 'Report (0)': 'Hesabat (0)', 'Notebook 1': 'Notebook 1',
    'Analysis report': 'Analiz hesabatı', 'Analysis findings': 'Analiz nəticələri', 'Report insight': 'Hesabat şərhi',
    'Selected features': 'Seçilmiş dəyişənlər', 'Selected metrics for each feature': 'Hər dəyişən üçün seçilmiş göstəricilər',
    'Python Lab': 'Python Lab', '(Shift+Enter)': '(Shift+Enter)', '▶ Run': '▶ İşlət',

    // Session 2 · confidence interval
    'Population:': 'Populyasiya:', 'estimate it': 'qiymətləndirin', 'with confidence': 'əminliklə',
    'Same data as Session 1, or upload a new file': 'Sessiya 1-dəki data və ya yeni fayl',
    'Choose features': 'Dəyişənləri seçin', 'Numerical features only': 'Yalnız rəqəmsal dəyişənlər',
    'Set the level': 'Səviyyəni yazın', '90%, 95%, 99% or any level': '90%, 95%, 99% və ya istənilən səviyyə',
    'Diagnostic analytics': 'Diagnostic analytics', '1 · TARGET VARIABLE': '1 · TARGET DƏYİŞƏN', '2 · FEATURES': '2 · DƏYİŞƏNLƏR',
    'The variable you want to explain, e.g. Attrition or MonthlyIncome.': 'İzah etmək istədiyiniz dəyişən, məs. Attrition və ya MonthlyIncome.',
    'Feature report →': 'Feature report →', 'Find duplicates': 'Dublikatları tap', 'Text patterns (regex)': 'Mətn pattern-ləri (regex)', '1 · TEXT COLUMN': '1 · MƏTN SÜTUNU', '2 · USE CASE': '2 · USE CASE',
    'Load text sample': 'Text sample yüklə', 'Apply pattern →': 'Pattern-i tətbiq et →', 'Extract match': 'Uyğunu çıxar', 'Match yes / no': 'Uyğundur: Yes / No', 'Replace with': 'Əvəz et',
    'Ignore case': 'Böyük-kiçik hərf fərqi yoxdur', 'Select a text column.': 'Mətn sütunu seçin.', 'Write a pattern.': 'Pattern yazın.', 'Missing values & outliers': 'Çatışmayan dəyərlər və outlier-lər', 'MISSING VALUE IMPUTATION · METHOD': 'MISSING VALUE IMPUTATION · METOD', 'OUTLIER TREATMENT': 'OUTLIER TREATMENT', 'TREATMENT': 'EMAL', 'STATISTICS': 'STATİSTİKA', 'DATA PREPARATION': 'DATA PREPARATION', 'DATA STEPS': 'DATA ADDIMLARI', '+ Add data': '+ Data əlavə et', 'Forward fill': 'Forward fill', 'Percentile': 'Percentile', 'Custom': 'Custom', 'Coerce': 'Coerce', 'Type a min, a max or both.': 'Min, max və ya hər ikisini yazın.', 'Backward fill': 'Backward fill', 'Interpolate': 'Interpolate', 'FEATURES': 'DƏYİŞƏNLƏR', '1 · WHAT TO FIX': '1 · NƏ DÜZƏLDİLSİN',
    'Missing values': 'Çatışmayan dəyərlər', 'Imputation': 'Imputation', 'Outliers': 'Outlier-lər', 'Treatment': 'Treatment', 'DETECTION': 'AŞKARLAMA',
    'IQR rule': 'IQR qaydası', '2 · FEATURES WITH MISSING VALUES': '2 · ÇATIŞMAYAN DƏYƏRİ OLAN DƏYİŞƏNLƏR', '2 · FEATURES WITH OUTLIERS': '2 · OUTLIER-İ OLAN DƏYİŞƏNLƏR',
    'Impute missing values →': 'Çatışmayan dəyərləri doldur →', 'Treat outliers →': 'Outlier-ləri emal et →', 'Type the constant value.': 'Sabit dəyəri yazın.',
    'No missing values in this data. ✓': 'Bu datada çatışmayan dəyər yoxdur. ✓', 'No outliers found with this rule. ✓': 'Bu qayda ilə outlier tapılmadı. ✓', 'Missing': 'Çatışmayan', 'Encoding & scaling': 'Encoding və scaling', '1 · WHAT TO DO': '1 · NƏ EDİLSİN', 'METHOD': 'METOD',
    'Scale': 'Scale', 'Encode': 'Encode', 'Numerical features': 'Rəqəmsal dəyişənlər', 'Categorical features': 'Kateqorik dəyişənlər',
    '2 · NUMERICAL FEATURES': '2 · RƏQƏMSAL DƏYİŞƏNLƏR', '2 · CATEGORICAL FEATURES': '2 · KATEQORİK DƏYİŞƏNLƏR',
    'Add scaled features →': 'Scale olunmuş sütunları əlavə et →', 'Add encoded features →': 'Encode olunmuş sütunları əlavə et →',
    'Save data · CSV': 'Datanı saxla · CSV', 'Save data · Excel': 'Datanı saxla · Excel', 'Category': 'Kateqoriya', 'Code': 'Kod', 'New column = 1': 'Yeni sütun = 1', 'Find duplicates →': 'Dublikatları tap →',
    '1 · HOW TO COMPARE': '1 · NECƏ MÜQAYİSƏ EDİLSİN', '2 · COLUMNS': '2 · SÜTUNLAR', 'Full row': 'Tam sətir', 'By column': 'Sütuna görə',
    'All columns are the same': 'Bütün sütunlar eynidir', 'The chosen columns are the same': 'Seçilmiş sütunlar eynidir',
    'Remove duplicates': 'Dublikatları sil', 'Save as new file · CSV': 'Yeni fayl kimi saxla · CSV', 'Save as new file · Excel': 'Yeni fayl kimi saxla · Excel',
    'Select at least one column.': 'Ən azı bir sütun seçin.', 'Row': 'Sətir', 'Strength': 'Güc', 'Coefficient': 'Əmsal', 'Significance': 'Əhəmiyyətlilik', 'Test': 'Test', 'Statistical tests': 'Statistik testlər', 'Correlation matrix': 'Correlation matrix',
    'Choose a target variable.': 'Target dəyişən seçin.', 'features selected': 'dəyişən seçilib',
    'Assumptions': 'Fərziyyələr', 'Result': 'Nəticə', 'Groups': 'Qruplar', 'Highest mean': 'Ən yüksək orta',
    'The correlation matrix needs at least two numerical features.': 'Correlation matrix üçün ən azı iki rəqəmsal dəyişən lazımdır.',
    'Confidence interval': 'Etibarlılıq intervalı', '1 · NUMERICAL FEATURES': '1 · RƏQƏMSAL DƏYİŞƏNLƏR', '2 · CONFIDENCE LEVEL': '2 · ETİBARLILIQ SƏVİYYƏSİ',
    'Common levels: 90%, 95%, 99%. A higher level gives a wider interval.': 'Ən çox istifadə olunan: 90%, 95%, 99%. Səviyyə yüksəldikcə interval genişlənir.',
    'Calculate interval →': 'İntervalı hesabla →', 'feature selected': 'dəyişən seçilib',
    'Enter a confidence level between 1 and 99.9 (%).': '1 ilə 99.9 arasında etibarlılıq səviyyəsi yazın (%).',
    'No numerical columns were found in this data.': 'Bu datada rəqəmsal sütun tapılmadı.',
    'Could not read this file here. Upload it in Session 1 › Data.': 'Faylı burada oxumaq olmadı. Sessiya 1 › Data bölməsində yükləyin.',
    'Feature': 'Dəyişən', 'Mean x̄': 'Orta x̄', 'Std s': 'Std s', 'Std error s/√n': 'Standart xəta s/√n', 't (α/2, n−1)': 't (α/2, n−1)',
    'Margin of error': 'Xəta həddi', 'Lower': 'Aşağı hədd', 'Upper': 'Yuxarı hədd',
    'Sessions 1 and 2 are available.': 'Sessiya 1 və 2 açıqdır.', '. Until then, Sessions 1 and 2 are available.': '. O vaxta qədər Sessiya 1 və 2 açıqdır.',
    // locked sessions
    'not available yet': 'hələ açıq deyil', 'This session’s materials open on': 'Bu sessiyanın materialları açılır:',
    '. Until then, Session 1 is available.': '. O vaxta qədər Sessiya 1 açıqdır.',
    'Saturday, 5 December 2026': '5 dekabr 2026, şənbə', 'Saturday, 12 December 2026': '12 dekabr 2026, şənbə',
    'Saturday, 19 December 2026': '19 dekabr 2026, şənbə', 'Saturday, 26 December 2026': '26 dekabr 2026, şənbə',
    'Saturday, 2 January 2027': '2 yanvar 2027, şənbə', 'December 2026': 'Dekabr 2026', 'January 2027': 'Yanvar 2027', 'Saturday': 'Şənbə',
    'Go to Session 1 →': 'Sessiya 1-ə keç →', 'Practise in Python Lab': 'Python Lab-da məşq et',
    'Session 2 · Data Science Academy · Statistics and Machine Learning class': 'Sessiya 2 · Data Science Academy · Statistika və Maşın Öyrənməsi dərsi',
    'Session 3 · Data Science Academy · Statistics and Machine Learning class': 'Sessiya 3 · Data Science Academy · Statistika və Maşın Öyrənməsi dərsi',
    'Session 4 · Data Science Academy · Statistics and Machine Learning class': 'Sessiya 4 · Data Science Academy · Statistika və Maşın Öyrənməsi dərsi',
    'Session 5 · Data Science Academy · Statistics and Machine Learning class': 'Sessiya 5 · Data Science Academy · Statistika və Maşın Öyrənməsi dərsi',
    'Session 6 · Data Science Academy · Statistics and Machine Learning class': 'Sessiya 6 · Data Science Academy · Statistika və Maşın Öyrənməsi dərsi',
    '1 Session · Data Science Academy · Statistics and Machine Learning class': 'Sessiya 1 · Data Science Academy · Statistika və Maşın Öyrənməsi dərsi',
    'HR Analytics · Descriptive statistics report': 'HR Analitika · Təsviri statistika hesabatı',
    // Claude assistant messages
    'The Claude assistant is not connected on this site yet.': 'Claude assistenti bu saytda hələ qoşulmayıb.',
    'Claude is not allowed for this page. Allow it when claude.ai asks, then try again.': 'Bu səhifə üçün Claude-a icazə verilməyib. claude.ai soruşanda icazə verin və yenidən cəhd edin.',
    'Too many requests or your usage limit was reached. Please wait and try again.': 'Həddindən çox sorğu və ya istifadə limitinə çatılıb. Bir az gözləyib yenidən cəhd edin.',
    'Claude is not available for this account.': 'Claude bu hesab üçün əlçatan deyil.', 'Please sign in to claude.ai again.': 'claude.ai-yə yenidən daxil olun.',
    'Claude declined this request. Try asking differently.': 'Claude bu sorğunu rədd etdi. Başqa cür soruşun.',
    'The conversation is too long. Click New chat.': 'Söhbət çox uzundur. New chat-a klikləyin.', 'The answer was cut short.': 'Cavab yarımçıq kəsildi.',
    'Claude is setting the site’s descriptive analytics…': 'Claude saytın təsviri analitikasını qurur…',
    'Claude is showing frequencies on the site…': 'Claude saytda tezlikləri göstərir…'
  };

  var NUM = '([\\d.,\\s\\u00a0-]+)';
  var PATS = [
    [new RegExp('^' + NUM + ' features? · ' + NUM + ' chart types? = ' + NUM + ' charts? · (.+)$'), '$1 dəyişən · $2 qrafik növü = $3 qrafik · $4'],
    [new RegExp('^' + NUM + ' features? × ' + NUM + ' metrics? selected$'), '$1 dəyişən × $2 göstərici seçilib'],
    [new RegExp('^' + NUM + ' categorical features? selected$'), '$1 kateqorial dəyişən seçilib'],
    [new RegExp('^' + NUM + ' features? selected$'), '$1 dəyişən seçilib'],
    [new RegExp('^' + NUM + ' · coded$'), '$1 · kodlaşdırılmış'],
    [new RegExp('^' + NUM + ' missing$'), '$1 çatışmayan'],
    [/^n (.+) · mean (.+) · median (.+) · skew (.+) · kurt (.+)$/, 'n $1 · orta $2 · median $3 · asimmetriya $4 · ekstses $5'],
    [/^Checks run on (.+?)(?: \(HR sample\))?: (.+?) rows, (.+?) columns\. Upload a file in the Data workspace above and this part updates\.$/,
      'Yoxlamalar $1 üzərində aparılır: $2 sətir, $3 sütun. Yuxarıdakı Data bölməsində fayl yükləsəniz, bu hissə yenilənəcək.'],
    [/^(\d[\d.]*%) CONFIDENCE INTERVAL FOR THE POPULATION MEAN · (.+)$/, '$1 ETİBARLILIQ İNTERVALI · POPULYASİYANIN ORTASI · $2'],
    [/^Not enough values \(n = (\d+)\)\.$/, 'Dəyər kifayət deyil (n = $1).'],
    [/^Formula: x̄ ± t$/, 'Düstur: x̄ ± t'],
    [/^ · s \/ √n · α = (.+)\. With large n the t value is close to z \(95% → 1\.96\)\.$/, ' · s / √n · α = $1. n böyük olanda t dəyəri z-yə yaxındır (95% → 1.96).'],
    [/^Histogram of (.+)$/, '$1 histoqramı'], [/^Boxplot of (.+)$/, '$1 qutu qrafiki'], [/^Density of (.+)$/, '$1 sıxlığı'],
    [/^Q–Q plot of (.+)$/, '$1 Q–Q qrafiki'], [/^Frequencies · (.+)$/, 'Tezliklər · $1'], [/^Descriptive statistics for (.+)$/, '$1 üçün təsviri statistika'],
    [/^Code, cell (\d+)$/, 'Kod, xana $1'], [/^Run cell (\d+)$/, 'Xana $1-i işlət'], [/^Delete cell (\d+)$/, 'Xana $1-i sil'],
    [/^Close tab (.+)$/, 'Vərəqi bağla: $1'], [/^\[(.)\]\s+cell (\d+)$/, '[$1]  xana $2'], [/^Figure output of cell (\d+)$/, 'Xana $1-in qrafik nəticəsi'],
    [/^(.+) rows · (.+) columns$/, '$1 sətir · $2 sütun'], [/^(.+) rows$/, '$1 sətir'], [/^(.+) columns$/, '$1 sütun'],
    [/^(.+) of (.+) numerical features have outliers$/, '$2 rəqəmsal dəyişəndən $1-də kənar dəyər var'],
    [/^Data quality · Missing values$/, 'Data keyfiyyəti · Çatışmayan dəyərlər'], [/^Data quality · Outliers \(IQR and z-score\)$/, 'Data keyfiyyəti · Kənar dəyərlər (IQR və z-score)']
  ];
  var KEY = 'lab_lang', ATTRS = ['placeholder', 'title', 'aria-label'];
  var SKIP = 'script,style,textarea,pre,code,#fmt,.lco,.lerr,.cm-editor,[data-noi18n]';
  var SKIP_A = 'script,style,pre,code,#fmt,.lco,.lerr,[data-noi18n]';
  var orig = new WeakMap(), lang = 'en';
  try { lang = localStorage.getItem(KEY) === 'az' ? 'az' : 'en'; } catch (e) { /* storage off */ }

  function skip(el) { return !el || (el.closest && el.closest(SKIP)); }
  function tr(s) {
    var k = s.trim();
    if (!k) return null;
    var v = AZ[k] || AZ[k.replace(/&amp;/g, '&')];
    if (!v) {
      for (var i = 0; i < PATS.length && !v; i++) if (PATS[i][0].test(k)) v = k.replace(PATS[i][0], PATS[i][1]);
      if (!v) return null;
    }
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
    if (!el || (el.closest && el.closest(SKIP_A))) return;
    ATTRS.forEach(function (a) {
      if (!el.hasAttribute(a)) return;
      var d = 'data-i18n-' + a, en = el.getAttribute(d), cur = el.getAttribute(a);
      if (lang === 'en') { if (en != null) { el.setAttribute(a, en); el.removeAttribute(d); } return; }
      var base = en != null && cur === tr(en) ? en : cur, t = tr(base);
      if (t != null) { if (en !== base) el.setAttribute(d, base); if (cur !== t) el.setAttribute(a, t); }
    });
  }
  function walk(root) {
    if (root.nodeType === 3) { textNode(root); return; }
    if (root.nodeType !== 1) return;
    attrs(root);
    if (skip(root)) return;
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
    try { ms.forEach(function (m) { if (m.type === 'characterData') textNode(m.target); else if (m.type === 'attributes') attrs(m.target); else [].forEach.call(m.addedNodes, walk); }); }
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
    mo.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    set(lang);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  window.LAB_I18N = { set: set, get: function () { return lang; } };
})();
