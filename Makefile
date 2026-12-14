# Makefile do ARA 468 Consulta — GraphQL em TypeScript.
# Node 22+ com type stripping nativo: sem build, sem dependências.

.PHONY: build test demo grafico serve assets check clean

build:
	./bin/ara468 --version

test:
	node --test tests/*.test.ts

demo:
	./bin/ara468 demo

grafico:
	./bin/ara468 grafico > assets/grafico.svg

serve:
	./bin/ara468 serve

assets:
	python3 tools/gerar_assets.py

check: test
	./bin/ara468 grafico > /tmp/ara468-grafico-check.svg
	diff assets/grafico.svg /tmp/ara468-grafico-check.svg
	./bin/ara468 demo > /dev/null

clean:
	rm -rf node_modules dist
