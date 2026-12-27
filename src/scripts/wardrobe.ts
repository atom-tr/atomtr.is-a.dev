const picture = document.getElementById('chow') as HTMLImageElement;
const wardrobe = document.getElementById('wardrobe')!;
const worn = { fur: 'black', clothes: 'red' };

wardrobe.addEventListener('click', (event) => {
  const button = (event.target as Element).closest('button');
  if (!button) return;
  const part = button.dataset.fur ? 'fur' : 'clothes';
  worn[part] = button.dataset[part]!;
  wardrobe.querySelectorAll(`[data-${part}]`).forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
  picture.src = `/runningpet/chow/${worn.fur}-${worn.clothes}.webp`;
  const clothes = worn.clothes === 'anubis' ? 'an Anubis costume' : `a ${worn.clothes} hoodie`;
  picture.alt = `Chow Chow with ${worn.fur} fur in ${clothes}`;
});
