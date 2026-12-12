FROM python:3.12-slim-bookworm
ENV PYTHONUNBUFFERED=1
WORKDIR /app
COPY src/requirements.txt /app/
RUN pip install --no-cache-dir -r requirements.txt
COPY src /app/
EXPOSE 5000
VOLUME /data
# single worker: SQLite file is shared and writes are serialised in-process
CMD ["gunicorn", "-w", "1", "--threads", "4", "-b", "0.0.0.0:5000", "main:build_default_app()"]
