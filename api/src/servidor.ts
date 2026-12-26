import { criarApp } from "./app.ts";
import { conectar } from "./banco.ts";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Defina DATABASE_URL com o endereço do PostgreSQL.");
  process.exit(1);
}

const banco = conectar(url);
const porta = Number(process.env.PORT ?? 3000);
const servidor = criarApp(banco.consultar).listen(porta, () => {
  console.log(`API na porta ${porta}`);
});

// Termina os pedidos em andamento antes de sair, para a atualização não cortar ninguém.
for (const sinal of ["SIGTERM", "SIGINT"] as const) {
  process.once(sinal, () => {
    servidor.close(async () => {
      await banco.encerrar();
      process.exit(0);
    });
  });
}
