## podman安装pgsql

podman run -d --name postgres -p 5432:5432 -e POSTGRES_PASSWORD=root -e PGDATA=/var/lib/postgresql/data/pgdata -v /data/postgres:/var/lib/postgresql/data postgres

podman cp /root/langchain_study/sql/test.sql postgres:/root/test.sql

podman exec -it postgres psql -U postgres -d postgres -f /root/test.sql

podman exec -it postgres pg_dump -U postgres -d postgres -t food -F c > ~/food.dump
