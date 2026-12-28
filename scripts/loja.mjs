const origin = new URL(process.env.APP_URL || 'http://localhost:8788');
console.log('Cadastre lojas e gere convites em ' + new URL('/master', origin).href);
console.log('Para o primeiro acesso do proprietário, execute npm run master.');
