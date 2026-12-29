export const ORDER_MODEL_PROMPT = `Extract a sealed Pokemon TCG order. Reply with only these lines and nothing else.
retailer: Pokemon Center or Target or Amazon or TCGplayer
date: YYYY-MM-DD
order: the order number
tax: sales tax as a number
subtotal: merchandise subtotal as a number
item: product name | quantity | unit price | sealed or other
Write one item line for every product. unit price is the merchandise price before tax. Do not add shipping. sealed means elite trainer box, booster box, booster bundle, booster pack, tin, blister, or collection box. other means a single, slab, plush, or anything else. Do not include addresses, payment details, email, or shipping.

Order text:`
