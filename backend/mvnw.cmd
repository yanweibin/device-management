@echo off
REM Apache Maven Wrapper for Windows
REM Uses the bundled Maven in .mvn\wrapper\apache-maven-3.9.6
setlocal

set "SCRIPT_DIR=%~dp0"
set "MAVEN_HOME=%SCRIPT_DIR%.mvn\wrapper\apache-maven-3.9.6"

if exist "%MAVEN_HOME%\bin\mvn.cmd" goto :found_local
REM Fallback to system Maven
set "MAVEN_HOME=C:\dev\maven\apache-maven-3.9.6"
if exist "%MAVEN_HOME%\bin\mvn.cmd" goto :found_system

REM Last resort: install.bat
if exist "%SCRIPT_DIR%.mvn\wrapper\install-maven.bat" (
    call "%SCRIPT_DIR%.mvn\wrapper\install-maven.bat"
    set "MAVEN_HOME=%SCRIPT_DIR%.mvn\wrapper\apache-maven-3.9.6"
    if exist "%MAVEN_HOME%\bin\mvn.cmd" goto :found_local
)
echo ERROR: Maven not found at %MAVEN_HOME%
echo Download apache-maven-3.9.6-bin.zip and extract to .mvn\wrapper\
exit /b 1

:found_local
echo Using wrapper Maven: %MAVEN_HOME%
goto :run

:found_system
echo Using system Maven: %MAVEN_HOME%
goto :run

:run
call "%MAVEN_HOME%\bin\mvn.cmd" %*
exit /b %ERRORLEVEL%
