# Проверки дневника

Открывают приложение в headless Chromium (без сервера и без интернета) и проверяют
сохранение урока, резервную копию, защиту от вредной разметки и запуск.

    npm install --no-save playwright
    npx playwright install chromium
    node tests/regression.js

Запускайте перед выкладкой изменений.
