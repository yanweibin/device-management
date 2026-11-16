# ---- 后端构建阶段 ----
FROM eclipse-temurin:17-jdk-alpine AS builder
WORKDIR /app
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN chmod +x mvnw && ./mvnw dependency:go-offline -B
COPY src src
RUN ./mvnw package -DskipTests -B

# ---- 运行阶段 ----
FROM eclipse-temurin:17-jre-alpine
WORKDIR /app

# 创建上传目录
RUN mkdir -p /app/uploads

COPY --from=builder /app/target/*.jar app.jar

EXPOSE 8080

# Jasypt 主密码通过环境变量注入
ENV JASYPT_ENCRYPTOR_PASSWORD=""
ENV FILE_UPLOAD_DIR="./uploads"

ENTRYPOINT ["sh", "-c", "java -jar app.jar"]
