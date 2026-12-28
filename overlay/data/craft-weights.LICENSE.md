# Licença e crédito de `craft-weights.json`

- **O que é:** o peso estimado de cada mod, usado na aba Craft para calcular chances. **Não são números oficiais**: a Grinding Gear Games não publica os pesos do Path of Exile 2.
- **Origem:** [PoE2DB](https://poe2db.tw/us/), que publica o conteúdo sob CC BY-NC-SA 3.0. Lido do arquivo `data/craft-data.json` do [affixsmith](https://github.com/ThirstyFishX/affixsmith), de ThirstyFishX e colaboradores, que compartilha esse arquivo sob a mesma licença. O commit e a versão do jogo estão dentro do JSON.
- **Licença:** [Creative Commons Atribuição-NãoComercial-CompartilhaIgual 3.0 (CC BY-NC-SA 3.0)](https://creativecommons.org/licenses/by-nc-sa/3.0/), texto completo em https://creativecommons.org/licenses/by-nc-sa/3.0/legalcode. Vale só para `craft-weights.json`, não para o código do app.
- **O que isso exige:** manter este crédito e este aviso, **não usar com fim comercial** e compartilhar versões alteradas com a mesma licença. Se o app um dia for vendido ou ganhar dinheiro, este arquivo tem de sair; sem ele, a aba Craft volta a contar todos os mods com peso igual.
- **Mudanças feitas:** ficaram só os pesos dos mods de equipamentos e frascos, juntados por id do mod, classe do item e tipo de armadura (`craft-weights-gera.js`). Nenhum peso foi alterado aqui. O affixsmith já tinha ajustado alguns pela nota do patch 1.0.1 e emprestado outros da página de outra classe.
- **Peso 0:** quer dizer que o PoE2DB não tem o número. O app usa a mediana dos vizinhos e marca como "sem dado".

Os nomes dos mods e os itens do jogo são da Grinding Gear Games. O PoE2DB, o affixsmith e a Grinding Gear Games não têm ligação com este app nem o endossam.
