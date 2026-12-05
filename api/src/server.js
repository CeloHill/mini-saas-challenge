import { createApp } from './app.js';

const PORT = Number(process.env.PORT ?? 3333);

const app = createApp();

app.listen(PORT, (error) => {
  if (error) throw error;
  console.log(`API listening on http://localhost:${PORT}`);
});
