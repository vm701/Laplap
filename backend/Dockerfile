# laplap-api image (INF-06). The jar is built on an x86 runner; this file only copies it onto an
# arm64 JRE base, so `docker buildx --platform linux/arm64` needs no emulation (no RUN steps).
FROM eclipse-temurin:25-jre

ENV JAVA_TOOL_OPTIONS="-Duser.timezone=UTC -XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError" \
    SPRING_PROFILES_ACTIVE=prod

WORKDIR /app
COPY build/libs/app.jar /app/app.jar

USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
