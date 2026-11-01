FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN useradd --uid 10001 --create-home app && mkdir -p /app/instance && chown -R app:app /app && chmod +x /app/start.sh
USER app
ENV APP_ENV=production PYTHONUNBUFFERED=1
EXPOSE 5000 8080
CMD ["/bin/sh", "/app/start.sh"]
