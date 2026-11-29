FROM mcr.microsoft.com/playwright/python:v1.55.0-noble
RUN pip install --no-cache-dir playwright==1.55.0 openpyxl==3.1.5 && playwright install chrome
COPY execute.py spreadsheet_import.py /opt/factory/
USER pwuser
ENV HOME=/tmp PYTHONUNBUFFERED=1
ENTRYPOINT ["python", "/opt/factory/execute.py", "/job.json"]
