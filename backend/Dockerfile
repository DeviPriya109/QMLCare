FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /srv
# Dependencies are a separate step, so Docker reuses them when only the code changes.
COPY pom.xml .
RUN mvn --batch-mode --quiet dependency:go-offline
COPY src src
RUN mvn --batch-mode --quiet package -DskipTests

FROM eclipse-temurin:21-jre
WORKDIR /srv
COPY --from=build /srv/target/qmlcare.jar app.jar
RUN useradd --system app
USER app
EXPOSE 8000
CMD ["java", "-XX:MaxRAMPercentage=70", "-jar", "app.jar"]
