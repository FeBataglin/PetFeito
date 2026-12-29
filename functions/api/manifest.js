export function onRequestGet({ request }) {
  const slug = new URL(request.url).searchParams.get('loja');
  if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(slug || '')) return new Response(null, { status: 400 });
  return Response.json(
    {
      id: '/' + slug,
      name: 'PetFeito · ' + slug,
      short_name: 'PetFeito',
      description: 'Agenda, pets e boletins da sua loja',
      lang: 'pt-BR',
      start_url: '/' + slug,
      scope: '/',
      display: 'standalone',
      theme_color: '#15564b',
      background_color: '#f5f7f6',
      icons: [192, 512].map((size) => ({
        src: '/marca/petfeito-' + size + '.png',
        sizes: size + 'x' + size,
        type: 'image/png',
      })),
    },
    { headers: { 'Content-Type': 'application/manifest+json' } },
  );
}
