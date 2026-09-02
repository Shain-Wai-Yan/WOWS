FROM grafana/alloy:v1.19.0
COPY observability/alloy/config.alloy /etc/alloy/config.alloy
ENTRYPOINT ["/bin/alloy", "run", "/etc/alloy/config.alloy", "--storage.path=/var/lib/alloy/data"]
