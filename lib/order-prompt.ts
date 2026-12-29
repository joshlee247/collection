export const ORDER_MODEL_PROMPT = `Read this order email. Reply with only these lines and nothing else. No blank lines.
First line: the order number only.
retailer: the store name
date: YYYY-MM-DD, or none if the email has no date
taxRate: sales tax as a percent, like 8.25. If the email shows tax dollars and a merchandise subtotal, taxRate is tax divided by subtotal times 100. If there is no tax, write 0. Do not write the dollar tax or the subtotal.
item: product name | quantity | unit price | sealed or other
Write one item line for every product. unit price is the price before tax, with no dollar sign. Do not add shipping. sealed means a sealed Pokemon TCG product, including elite trainer box, booster box, booster bundle, booster pack, tin, blister, poster collection, binder collection, tech sticker collection, super-premium collection, ex box, or collection box. other means a single, slab, plush, or anything else.
Do not include addresses, payment details, email, shipping, or the order number after the first line.

Order text:`
