# %% 0 · Sessiya 1 · R practice — Data Science Academy, Statistics & Machine Learning
# Alətlər: R, RStudio / Posit Cloud, Google Colab (R runtime), base R: vector, list, data.frame, graphics, stats.
# Hər hissə ayrıca cell-dir: yuxarıdan aşağı Run edin (Shift + Enter). Python-dakı eyni mövzular, R ilə.
print("Salam, Data Science!")

# %% 1 · Sintaksis, dəyişənlər, operatorlar və əsas data tipləri
age <- 25; salary <- 1500.5; name <- "Aysel"; is_student <- TRUE   # numeric, numeric, character, logical
print(c(class(age), class(salary), class(name), class(is_student)))
print(c(age + 5, salary * 2, 17 %/% 5, 17 %% 5, 2 ^ 3))
print(age > 18 && is_student)
print(c(toupper(name), substr(name, 1, 1), paste(rev(strsplit(name, "")[[1]]), collapse = "")))
cat(name, age, "yaşındadır\n")

# %% 2 · Vector, list (Python-da list, tuple, dictionary)
scores <- c(70, 85, 92, 58)                        # vector: eyni tipli elementlər
scores <- c(scores, 77)
scores <- sort(scores)
point <- c(lat = 40.4, lon = 49.9)                 # adlı vector
student <- list(name = "Aysel", scores = scores)   # list: key → value (dictionary kimi)
student$city <- "Baku"
print(scores); print(scores[length(scores)]); print(scores[2:3]); print(length(scores)); print(point["lat"])
print(names(student)); print(student$city)
# Diqqət: R-da indeks 1-dən başlayır (Python-da 0-dan)

# %% 3 · Şərti ifadələr (if / else if / else) və dövrlər (for, while)
for (s in scores) {
  if (s >= 90) {
    grade <- "A"
  } else if (s >= 70) {
    grade <- "B"
  } else {
    grade <- "C"
  }
  cat(s, grade, "\n")
}
i <- 0
while (i < 3) {
  i <- i + 1
}
cat("while bitdi, i =", i, "\n")

# %% 4 · Funksiyalar: function, sapply, Filter, Map
result <- function(s, pass_mark = 60) {            # function: adı, parametri, default dəyəri var
  ifelse(s >= pass_mark, "keçdi", "kəsildi")
}
square <- function(x) x^2                          # bir sətirlik funksiya (Python-da lambda)
names <- c("Aysel", "Rustam", "Leyla", "Kamran", "Nigar")
print(sapply(scores, result))                      # sapply: hər elementə funksiya (Python-da map)
print(sapply(1:3, square))
print(Filter(function(s) s >= 75, scores))         # Filter: TRUE olanları saxlayır
print(setNames(scores, names))                     # adları ballarla cütləyir (Python-da zip)

# %% 5 · Xətalarla işləmə (error handling): tryCatch / finally
for (x in list(5, 0, "a")) {
  tryCatch({
    if (is.numeric(x) && x == 0) stop("0-a bölmək olmaz")
    print(10 / x)
  }, error = function(e) {
    cat("Xəta:", conditionMessage(e), "\n")
  }, finally = {
    cat("yoxlandı:", format(x), "\n")
  })
}

# %% 6 · Matrix: dim, indexing, riyazi əməliyyatlar (Python-da NumPy)
a <- matrix(1:6, nrow = 2, byrow = TRUE)
print(a); print(dim(a)); print(a[2, 3]); print(a[, 1])
print(a * 10)
print(mean(a)); print(colSums(a)); print(seq(0, 8, by = 2)); print(matrix(0, 2, 2))

# %% 7 · data.frame və məlumatların oxunması (Python-da Pandas)
s <- setNames(scores, names)                       # adlı vector: bir sütun + adlar
print(s); cat("mean:", mean(s), "\n")
hr <- df                                           # Lab: Data workspace-dəki data artıq df-dədir
# RStudio / Colab: hr <- read.csv("HR_Analytics_data.csv")
head(hr)

# %% 8 · İlkin emal: str, boş dəyərlər, təkrarlar, lazımsız sütunlar, yeni sütun
str(hr[, 1:8])
cat("dim:", dim(hr), "| boş dəyər:", sum(is.na(hr)), "| təkrar sətir:", sum(duplicated(hr)), "\n")
hr <- hr[, !(names(hr) %in% c("EmployeeCount", "StandardHours", "Over18"))]
hr <- hr[!duplicated(hr), ]
if ("Age" %in% names(hr)) hr$AgeGroup <- cut(hr$Age, breaks = c(17, 30, 45, 60), labels = c("18-30", "31-45", "46-60"))
summary(hr[, sapply(hr, is.numeric)][, 1:6])

# %% 9 · Seçmə, filter və aggregate (Python-da groupby)
print(head(hr[hr$Age < 25, c("Age", "Department", "MonthlyIncome")]))
print(table(hr$Department))
aggregate(MonthlyIncome ~ Department, data = hr, FUN = function(v) c(mean = round(mean(v)), median = median(v), count = length(v)))

# %% 10 · Vizuallaşdırma: base R graphics
par(mfrow = c(1, 3))
hist(hr$Age, breaks = 20, main = "Age · histogram", xlab = "Age")
barplot(table(hr$Department), main = "Department · bar", las = 2, cex.names = 0.7)
plot(hr$TotalWorkingYears, hr$MonthlyIncome, pch = 16, cex = 0.5, main = "TotalWorkingYears vs MonthlyIncome")
par(mfrow = c(1, 1))
boxplot(MonthlyIncome ~ Department, data = hr, main = "MonthlyIncome by Department")

# %% 11 · AI ilə işləmək: Claude və ChatGPT
# Prompt nümunəsi: "hr data.frame-də Department üzrə Attrition faizini hesablayan R kodu yaz və izah et."
# AI-ın verdiyi kodu oxuyun, işlədin, nəticəni yoxlayın:
round(100 * tapply(hr$Attrition == "Yes", hr$Department, mean), 1)
