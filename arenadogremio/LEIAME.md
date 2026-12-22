# Arena do Grêmio em 3D

Cópia adaptada do projeto de Ronaldo (@oronaldox): https://github.com/RonaldoAP/arena-gremio, commit `f93a5ef` (21/12/2026).
O repositório original é público, mas não traz licença: confirme a autorização do autor antes de publicar.

## O que mudou em relação ao original

- `livre.js` e `livre.css`: modo livre (voo). Não existem no original.
- `app.js`: encaixes do modo livre. Procure por `LV` e `livre`.
- `index.html`: botão "Modo livre", "Ir para", velocidade, subir e descer, e o crédito em "Sobre o simulador". Saíram o redirecionamento para o site do autor e o manifesto de instalação.
- `penalti.html`: saiu o manifesto de instalação, e o "Sair" aponta direto para `index.html`.
- `motor.min.js`: three.js e os demais módulos do original, sem alteração, juntados e minificados (esbuild 0.28.2, alvo es2019). O `app.js` fica fora dele para poder ser editado sem compilar nada.
- Os dados existem só na versão compactada (`dados/`). O original também traz uma cópia em `.js` para navegadores anteriores a 2023.

## Créditos do original

- Mapa do bairro: © colaboradores do OpenStreetMap (ODbL). A altura dos prédios é estimada.
- Movimentos das pessoas: CMU Graphics Lab Motion Capture Database. "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217." Versão BVH de B. Hahne.
- Estátua esculpida sobre o corpo base do MakeHuman (CC0).
- Escudos: marcas do Grêmio e do Flamengo, usados só no estudo.
- Músicas: tocadas pelo player do YouTube, nada é hospedado aqui.
- three.js: licença MIT.

Projeto de estudo, sem vínculo com os clubes e sem venda de ingressos.
