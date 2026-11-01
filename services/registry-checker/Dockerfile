FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd -m checker
COPY app.py registry_checker.py survey.py survey-catalog.json survey-options.json ./
COPY templates ./templates
COPY static ./static
RUN mkdir /data && chown checker:checker /data
USER checker
ENV NREN_MODE=hosted NREN_RESULTS_DIR=/data
EXPOSE 8765
CMD ["python","app.py","--host","0.0.0.0","--port","8765"]
