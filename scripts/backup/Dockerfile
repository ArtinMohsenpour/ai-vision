# PostgreSQL's own tools plus age (file encryption). Keep the version equal to the database's.
FROM postgres:18-alpine
RUN apk add --no-cache age
COPY backup.sh restore-test.sh /usr/local/bin/
ENTRYPOINT []
CMD ["backup.sh"]
