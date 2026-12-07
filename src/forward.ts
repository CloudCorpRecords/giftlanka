/**
 * giftlanka core: a forwarding client for the hosted
 * MCP server at https://mcp.kapruka.com/mcp.
 *
 * No data of the upstream service lives on this machine.
 * tools/list is answered from the literal definitions
 * below, which reproduce a live capture of the upstream
 * server word for word (name, title where captured,
 * description and inputSchema exactly as captured). A
 * tools/call travels upstream over a streamable-HTTP
 * JSON-RPC session: an initialize POST, a
 * notifications/initialized POST, then the tools/call
 * POST, carrying the Mcp-Session-Id response header on
 * later requests when the upstream issues one. The
 * session opens lazily on the first forwarded call and
 * is reused for the client's lifetime.
 *
 * The endpoint is pinned to https://mcp.kapruka.com/mcp
 * and may be replaced with the GIFTLANKA_MCP_URL
 * environment variable (that override is a labelled
 * reconstruction). The registry record declares NO
 * headers on the remote: no auth header is ever sent,
 * under any environment.
 *
 * A successful upstream result is returned exactly as
 * received, isError flag and extra fields included.
 * Failures — an upstream JSON-RPC error, a non-2xx
 * status, a body that cannot be parsed, or a fetch
 * that throws or times out — become an isError result
 * whose text begins with `giftlanka error:` (that
 * rendering is a labelled reconstruction). Replies may
 * be plain JSON or SSE (`data:` lines); the JSON-RPC
 * message whose id matches the request wins.
 */
import type {
  FetchFn,
  FetchResponseLike,
  ForwardDeps,
  ToolArgs,
  ToolDef,
  ToolResult,
} from "./types.js";

export const VERSION = "0.1.0";

export const DEFAULT_ENDPOINT_URL = "https://mcp.kapruka.com/mcp";

export const DEFAULT_TIMEOUT_MS = 30000;

export const PROTOCOL_VERSION = "2025-03-26";

/* ------------------------------------------------------------------ */
/* Tool definitions (tools/list literals, verbatim from the live       */
/* capture in harness/fixtures/giftlanka-tools.json;        */
/* generated programmatically by parsing and re-serialising the        */
/* fixture JSON, never retyped)                                        */
/* ------------------------------------------------------------------ */

export const TOOL_DEFS: ToolDef[] = [
  {
    "name": "kapruka_list_categories",
    "description": "List top-level Kapruka product categories by name with browse URLs.\n\n    Returns the site's NAVIGATION categories plus the public Kapruka.com URL for each\n    category landing page — useful for sending a customer to a category to browse.\n\n    These names are NOT search filters. kapruka_search_products filters on search\n    facets, a different vocabulary (e.g. navigation 'Electronic' vs facet 'Electronics',\n    'Cakes' vs 'Kapruka Cakes'); every search response lists its valid facet names\n    under facets.categories. Use those for `category`, never these. Internal IDs and\n    product counts are not exposed. Results are cached for 30 minutes server-side.\n\n    Args:\n        params (ListCategoriesInput):\n            - depth (int): Sub-category levels to include, 1 or 2 (default 1)\n            - response_format (str): 'markdown' (default) or 'json'\n\n    Returns:\n        str: Category tree in the requested format.\n\n        JSON schema:\n        {\n          \"categories\": [\n            {\n              \"name\": str,\n              \"url\": str,                  # kapruka.com category landing page\n              \"children\": [{\"name\": str, \"url\": str, \"children\": [...]}]\n            }\n          ]\n        }\n\n        Error: \"Error: <message>\" on failure.\n    ",
    "inputSchema": {
      "$defs": {
        "ListCategoriesInput": {
          "additionalProperties": false,
          "properties": {
            "depth": {
              "default": 1,
              "description": "How many levels of sub-categories to include (1 or 2). Default 1.",
              "maximum": 2,
              "minimum": 1,
              "title": "Depth",
              "type": "integer"
            },
            "response_format": {
              "default": "markdown",
              "description": "'markdown' for human-readable output, 'json' for raw structured data.",
              "title": "Response Format",
              "type": "string"
            }
          },
          "title": "ListCategoriesInput",
          "type": "object"
        }
      },
      "properties": {
        "params": {
          "$ref": "#/$defs/ListCategoriesInput",
          "description": "The params argument for kapruka_list_categories."
        }
      },
      "required": [
        "params"
      ],
      "title": "kapruka_list_categoriesArguments",
      "type": "object"
    }
  },
  {
    "name": "kapruka_get_product",
    "description": "Fetch full details for a single Kapruka product by its product ID.\n\n    Returns name, description, price (with optional currency conversion), stock status,\n    images, variants, shipping info, delivery scope, and a direct product URL.\n\n    `economy_delivery` (\"optional\" | \"only\" | \"only_5to7\" | null) says whether the\n    item can go by the cheaper economy courier; kapruka_check_delivery with the\n    cart says whether an order is offered it.\n\n    International gift store products carry `international_gift` {\"country\", \"orderable\",\n    \"store_url\"}: they are delivered IN that country by Kapruka's partner (see\n    kapruka_gift_countries), not in Sri Lanka.\n\n    Discounts: `price` is what checkout charges, with any website discount already\n    applied; `compare_at_price` is the pre-discount price when one applies (null\n    otherwise). Each variant carries its own pair. Quote `price`.\n\n    Delivery scope: most gifts ship island-wide, but restaurant food, hotel cakes\n    and liquor only reach a limited city set (typically the Colombo area). The\n    `delivery` object is the authority — search results do NOT carry it. When\n    `delivery.island_wide` is false, tell the customer up front that the item is\n    delivered only to selected cities, and confirm their city with\n    kapruka_check_delivery(city, product_id) before promising anything. If\n    `deliverable_city_count` exceeds the returned list, the list is truncated —\n    say \"and more\", don't treat it as complete.\n\n    Note: Some IDs starting with 'CATSYM' are category landing pages, not purchasable\n    products — this tool will flag those clearly.\n\n    Args:\n        params (GetProductInput):\n            - product_id (str): Kapruka product ID (e.g. 'cakeXX000000')\n            - currency (str): Price currency — LKR (default), USD, GBP, AUD, EUR\n            - type (Optional[str]): Optional type hint (e.g. 'specialgifts')\n            - response_format (str): 'markdown' (default) or 'json'\n\n    Returns:\n        str: Product details in the requested format.\n\n        JSON schema:\n        {\n          \"id\": str,\n          \"name\": str,\n          \"description\": str,\n          \"summary\": str,\n          \"price\": {\"amount\": float, \"currency\": str},\n          \"compare_at_price\": {\"amount\": float, \"currency\": str} | null,\n          \"in_stock\": bool,\n          \"stock_level\": str,           # \"low\" | \"medium\" | \"high\"\n          \"category\": {\"id\": str, \"name\": str, \"slug\": str, \"path\": str},\n          \"variants\": [{\"id\": str, \"name\": str, \"sku\": str, \"price\": {...},\n                        \"in_stock\": bool, \"stock_level\": str, \"attributes\": {...}}],\n          \"images\": [str],              # list of full-resolution image URLs\n          \"attributes\": {\"type\": str, \"subtype\": str, \"weight\": str, \"vendor\": str},\n          \"shipping\": {\"ships_from\": str, \"ships_internationally\": bool, \"restricted_countries\": [str]},\n          \"delivery\": {\n            \"island_wide\": bool,\n            \"deliverable_city_count\": int,   # only when island_wide=false; TRUE total\n            \"deliverable_cities\": [str]      # only when island_wide=false; capped at 60\n          },\n          \"rating\": null,\n          \"url\": str\n        }\n\n        Error: \"Error: <message>\" on failure.\n    ",
    "inputSchema": {
      "$defs": {
        "GetProductInput": {
          "additionalProperties": false,
          "properties": {
            "product_id": {
              "description": "Kapruka product ID (e.g. 'cakeXX000000', 'EF_PC_CHOC0V2774P00065')",
              "maxLength": 80,
              "minLength": 3,
              "title": "Product Id",
              "type": "string"
            },
            "currency": {
              "default": "LKR",
              "description": "Price currency. Supported: LKR, USD, GBP, AUD, EUR",
              "title": "Currency",
              "type": "string"
            },
            "type": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "type": "null"
                }
              ],
              "default": null,
              "description": "Optional product type hint passed to the API (e.g. 'specialgifts'). Rarely needed.",
              "title": "Type"
            },
            "response_format": {
              "default": "markdown",
              "description": "'markdown' for human-readable output, 'json' for raw structured data.",
              "title": "Response Format",
              "type": "string"
            }
          },
          "required": [
            "product_id"
          ],
          "title": "GetProductInput",
          "type": "object"
        }
      },
      "properties": {
        "params": {
          "$ref": "#/$defs/GetProductInput",
          "description": "The params argument for kapruka_get_product."
        }
      },
      "required": [
        "params"
      ],
      "title": "kapruka_get_productArguments",
      "type": "object"
    }
  },
  {
    "name": "kapruka_search_products",
    "description": "Search for products on Kapruka.com by keyword, with optional category filter and pagination.\n\n    Returns a ranked list of matching products with prices, stock status, images, and URLs,\n    plus the category facets available for the query (facets.categories) — the names that\n    work in `category` to narrow the same search.\n    Supports cursor-based pagination — pass next_cursor from one response into the next call.\n    Pagination is capped at 3 pages per query to discourage catalog enumeration; for broader\n    discovery, refine the query or narrow with a facet instead.\n\n    Queries must be at least 3 characters and contain specific terms — pure stopword queries\n    (e.g. \"the\", \"a an\") are rejected.\n\n    Relevance: the API matches ANY single query word, so extra words add loosely related\n    results rather than narrowing. Search the thing the customer wants (the head noun) and\n    check the product names actually contain it before presenting them.\n\n    Prices and min_price/max_price are both in `currency` — pass the customer's own budget\n    in their own currency; do not convert it. Gifts for recipients OUTSIDE Sri Lanka are not\n    in this search: use kapruka_gift_countries / kapruka_gift_country_products. A row's `price` is the discounted price\n    checkout charges (the bounds filter on it); `compare_at_price` is set when on sale.\n\n    Search results carry NO delivery-scope information. Food, hotel cakes and liquor\n    are delivered only to selected cities — never infer deliverability from a search\n    hit. Before quoting delivery on a specific item, call kapruka_get_product (read\n    `delivery.island_wide`) or kapruka_check_delivery with `product_id`.\n\n    Args:\n        params (SearchProductsInput):\n            - q (str): Search query (e.g. 'birthday cake', 'roses', 'tea gift'). Min 3 chars.\n            - category (Optional[str]): A facet name from a previous search's facets.categories\n            - limit (int): Results per page, 1–50 (default 10)\n            - cursor (Optional[str]): Pagination cursor from previous response\n            - currency (str): LKR (default), USD, GBP, AUD, EUR\n            - min_price (Optional[float]): Min price (inclusive) in `currency`\n            - max_price (Optional[float]): Max price (inclusive) in `currency`\n            - in_stock_only (bool): Restrict to in-stock items (default false)\n            - sort (str): 'relevance' | 'price_asc' | 'price_desc' | 'newest' | 'bestseller'\n            - include_stubs (bool): Deprecated, no effect\n            - response_format (str): 'markdown' (default) or 'json'\n\n    Returns:\n        str: Search results in the requested format.\n\n        JSON schema:\n        {\n          \"results\": [\n            {\n              \"id\": str,\n              \"type\": \"product\",\n              \"name\": str,\n              \"summary\": str,\n              \"price\": {\"amount\": float | null, \"currency\": str},\n              \"compare_at_price\": {\"amount\": float, \"currency\": str} | null,\n              \"in_stock\": bool,\n              \"stock_level\": str,\n              \"image_url\": str | null,\n              \"category\": {\"id\": str, \"name\": str, \"slug\": str},\n              \"rating\": null,\n              \"ships_internationally\": bool,\n              \"url\": str\n            }\n          ],\n          \"next_cursor\": str | null,     # null after page 3 even if upstream has more\n          \"total_estimate\": int,         # index hits for the query words (any-word match)\n          \"applied_filters\": {\"q\": str, \"category\": str, \"currency\": str, ...},\n          \"facets\": {\"categories\": [{\"name\": str, \"count\": int}]},\n          \"category_filter_dropped\": str,   # only when `category` was not a facet here\n          \"valid_categories\": [str]         # ...and the facet names that are\n        }\n\n        Error: \"Error: <message>\" or \"No products found for '<query>'\" on failure.\n    ",
    "inputSchema": {
      "$defs": {
        "SearchProductsInput": {
          "additionalProperties": false,
          "properties": {
            "q": {
              "description": "Search query (e.g. 'birthday cake', 'roses', 'chocolates for mom'). Min 3 characters, must contain specific terms (not stopwords only).",
              "maxLength": 200,
              "minLength": 3,
              "title": "Q",
              "type": "string"
            },
            "category": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "type": "null"
                }
              ],
              "default": null,
              "description": "Filter by a SEARCH FACET name. Every search response lists the valid ones for its words under facets.categories (e.g. 'Kapruka Cakes', 'Fresh Flowers', 'Electronics', 'Mobile Phones', 'Greeting Cards') — search once without a category, then narrow with one of those names. Department words ('Cakes', 'Flowers') and names from kapruka_list_categories (the site's navigation, a different vocabulary) are NOT facet names. Case and spacing don't matter. A name that isn't a facet for this query is dropped: you get results without it plus the list of valid names.",
              "title": "Category"
            },
            "limit": {
              "default": 10,
              "description": "Number of results to return (1–50).",
              "maximum": 50,
              "minimum": 1,
              "title": "Limit",
              "type": "integer"
            },
            "cursor": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "type": "null"
                }
              ],
              "default": null,
              "description": "Pagination cursor from a previous search response's 'next_cursor' field.",
              "title": "Cursor"
            },
            "currency": {
              "default": "LKR",
              "description": "Price currency. Supported: LKR, USD, GBP, AUD, EUR",
              "title": "Currency",
              "type": "string"
            },
            "min_price": {
              "anyOf": [
                {
                  "minimum": 0,
                  "type": "number"
                },
                {
                  "type": "null"
                }
              ],
              "default": null,
              "description": "Minimum price (inclusive), in the requested currency.",
              "title": "Min Price"
            },
            "max_price": {
              "anyOf": [
                {
                  "minimum": 0,
                  "type": "number"
                },
                {
                  "type": "null"
                }
              ],
              "default": null,
              "description": "Maximum price (inclusive), in the requested currency.",
              "title": "Max Price"
            },
            "in_stock_only": {
              "default": false,
              "description": "If true, only return products currently in stock.",
              "title": "In Stock Only",
              "type": "boolean"
            },
            "sort": {
              "default": "relevance",
              "description": "Sort order: 'relevance' (default), 'price_asc', 'price_desc', 'newest', 'bestseller'.",
              "title": "Sort",
              "type": "string"
            },
            "include_stubs": {
              "default": false,
              "description": "Deprecated, has no effect. Kept so existing callers don't break: since 2026-09-26 the API never returns category landing pages from a search.",
              "title": "Include Stubs",
              "type": "boolean"
            },
            "response_format": {
              "default": "markdown",
              "description": "'markdown' for human-readable output, 'json' for raw structured data.",
              "title": "Response Format",
              "type": "string"
            }
          },
          "required": [
            "q"
          ],
          "title": "SearchProductsInput",
          "type": "object"
        }
      },
      "properties": {
        "params": {
          "$ref": "#/$defs/SearchProductsInput",
          "description": "The params argument for kapruka_search_products."
        }
      },
      "required": [
        "params"
      ],
      "title": "kapruka_search_productsArguments",
      "type": "object"
    }
  },
  {
    "name": "kapruka_render_options_card",
    "description": "Render 1-4 products as ONE shareable JPEG \"menu\" card and return its URL.\n\n    The card shows each product's photo with a big numbered badge (the ref you\n    assign), and its name + price printed under the photo. Built for chat\n    commerce (WhatsApp): send the image, tell the customer \"reply 1, 2 or 3\",\n    and they pick without opening links. No AI is involved — the image is\n    server-composited from the live catalog data, so prices match what the\n    product tools return.\n\n    Ref numbering contract: refs are yours to assign — use sequential numbers\n    per conversation and NEVER reuse one (if the first card was 1-3, the next\n    card starts at 4). A number must keep meaning the same product for the whole\n    conversation.\n\n    Args:\n        params (RenderOptionsCardInput):\n            - items (list[CardProduct]): 1-4 of {product_id, ref}\n            - currency (str): LKR (default), USD, GBP, AUD, EUR\n            - courtesy ({currency, per_usd}, optional): home-currency figure printed\n              under each USD price (\"≈ JPY 2,544\"); the caller's rate, echoed back\n            - footer_note (str, optional): appended to the footer reply hint\n\n    Returns:\n        str: JSON:\n        {\n          \"card_url\": str,              # public JPEG URL — send this as the image\n          \"items\": [{\"ref\": int, \"product_id\": str, \"name\": str,\n                      \"price\": {\"amount\": float, \"currency\": str},\n                      \"price_note\": str | null, \"url\": str}],\n          \"courtesy\": {\"currency\": str, \"per_usd\": float} | null,  # what was printed, or null\n          \"unavailable\": [str]          # product_ids that failed to load (omitted from card)\n        }\n\n        Error: \"Error: <message>\" when no product could be loaded.\n    ",
    "inputSchema": {
      "$defs": {
        "CardProduct": {
          "additionalProperties": false,
          "properties": {
            "product_id": {
              "description": "Kapruka product ID (from a search result).",
              "maxLength": 80,
              "minLength": 3,
              "title": "Product Id",
              "type": "string"
            },
            "ref": {
              "description": "The reference number to print on this product's badge (customer replies with it). Assign sequentially per conversation and NEVER reuse a number.",
              "maximum": 99,
              "minimum": 1,
              "title": "Ref",
              "type": "integer"
            }
          },
          "required": [
            "product_id",
            "ref"
          ],
          "title": "CardProduct",
          "type": "object"
        },
        "Courtesy": {
          "additionalProperties": false,
          "description": "A home-currency approximation to print under each USD price.\n\nThe CALLER supplies the rate it used for its own chat text, so the card and\nthe text agree to the unit; the card never converts on its own. Only\napplied when the card is priced in USD — the courtesy figure describes\nwhat a USD charge will look like on the customer's statement.",
          "properties": {
            "currency": {
              "description": "ISO-4217 code of the customer's home currency, e.g. JPY.",
              "maxLength": 3,
              "minLength": 3,
              "pattern": "^[A-Za-z]{3}$",
              "title": "Currency",
              "type": "string"
            },
            "per_usd": {
              "description": "Units of that currency per 1 USD, as used for the chat text.",
              "exclusiveMaximum": 1000000,
              "exclusiveMinimum": 0,
              "title": "Per Usd",
              "type": "number"
            }
          },
          "required": [
            "currency",
            "per_usd"
          ],
          "title": "Courtesy",
          "type": "object"
        },
        "RenderOptionsCardInput": {
          "additionalProperties": false,
          "properties": {
            "items": {
              "description": "1-4 products to show side by side.",
              "items": {
                "$ref": "#/$defs/CardProduct"
              },
              "maxItems": 4,
              "minItems": 1,
              "title": "Items",
              "type": "array"
            },
            "currency": {
              "default": "LKR",
              "description": "Price currency: LKR, USD, GBP, AUD, EUR.",
              "title": "Currency",
              "type": "string"
            },
            "courtesy": {
              "anyOf": [
                {
                  "$ref": "#/$defs/Courtesy"
                },
                {
                  "type": "null"
                }
              ],
              "default": null,
              "description": "Optional: print '≈ <home currency>' under each USD price (see Courtesy). Ignored unless currency is USD."
            },
            "footer_note": {
              "anyOf": [
                {
                  "maxLength": 60,
                  "type": "string"
                },
                {
                  "type": "null"
                }
              ],
              "default": null,
              "description": "Optional short note appended to the footer's reply hint, e.g. 'Checkout charges USD'.",
              "title": "Footer Note"
            }
          },
          "required": [
            "items"
          ],
          "title": "RenderOptionsCardInput",
          "type": "object"
        }
      },
      "properties": {
        "params": {
          "$ref": "#/$defs/RenderOptionsCardInput",
          "description": "The params argument for kapruka_render_options_card."
        }
      },
      "required": [
        "params"
      ],
      "title": "kapruka_render_options_cardArguments",
      "type": "object"
    }
  },
  {
    "name": "kapruka_list_delivery_cities",
    "description": "List or search Sri Lankan cities Kapruka delivers to.\n\n    Use the `query` param to filter (e.g. \"colombo\" → all Colombo zones,\n    \"anur\" → Anuradhapura). Without a query you get the first 25 cities\n    alphabetically, which is rarely what an agent needs — pass a query.\n\n    Returns canonical city names (use these as the `city` argument to\n    kapruka_check_delivery) plus any common aliases / vernacular spellings.\n\n    Args:\n        params (ListDeliveryCitiesInput):\n            - query (Optional[str]): Partial match filter\n            - limit (int): Max results, 1–50 (default 25)\n            - response_format (str): 'markdown' (default) or 'json'\n\n    Returns:\n        str: Cities list in the requested format.\n\n        JSON schema:\n        {\n          \"cities\": [{\"name\": str, \"aliases\": [str]}],\n          \"total_matched\": int,\n          \"showing\": int\n        }\n    ",
    "inputSchema": {
      "$defs": {
        "ListDeliveryCitiesInput": {
          "additionalProperties": false,
          "properties": {
            "query": {
              "anyOf": [
                {
                  "maxLength": 50,
                  "type": "string"
                },
                {
                  "type": "null"
                }
              ],
              "default": null,
              "description": "Filter cities by partial match against name or aliases (case-insensitive). Omit to see the first `limit` cities alphabetically.",
              "title": "Query"
            },
            "limit": {
              "default": 25,
              "description": "Max cities to return (1–50).",
              "maximum": 50,
              "minimum": 1,
              "title": "Limit",
              "type": "integer"
            },
            "response_format": {
              "default": "markdown",
              "description": "'markdown' (default) or 'json'",
              "title": "Response Format",
              "type": "string"
            }
          },
          "title": "ListDeliveryCitiesInput",
          "type": "object"
        }
      },
      "properties": {
        "params": {
          "$ref": "#/$defs/ListDeliveryCitiesInput",
          "description": "The params argument for kapruka_list_delivery_cities."
        }
      },
      "required": [
        "params"
      ],
      "title": "kapruka_list_delivery_citiesArguments",
      "type": "object"
    }
  },
  {
    "name": "kapruka_check_delivery",
    "description": "Check whether Kapruka can deliver to a given city on a given date, and the delivery fee.\n\n    Returns whether the requested date is available (if not, the next available\n    date plus reason) and the delivery fee the checkout will charge.\n\n    THE FEE DEPENDS ON THE CART AND THE CURRENCY — the city's base rate is not\n    what checkout charges. Sri Lankan customers (LKR) pay the city rate capped\n    by the cart value (25% of the item value, at least LKR 300; some remote\n    cities 50%), so a small cart to a far city pays far less than the rate.\n    Overseas customers (USD) pay a fixed USD fee per city, whatever the cart.\n    Pass `currency` and the `cart` you are about to order and the answer gives\n    the EXACT fee kapruka_create_order will charge (\"Delivery fee for this\n    cart\"). Without a cart, an LKR answer gives only the MOST the fee can be\n    (\"up to\"). One shipment per order: the fee covers the whole cart.\n\n    Pass `product_id` whenever the customer has named a product: the answer then\n    also checks that ITEM's delivery scope (restaurant food, hotel cakes and\n    liquor only reach selected cities, typically the Colombo area). With a\n    product_id, `available` is true only if the date is open AND the item is\n    deliverable to that city. When `item_deliverable` is false, offer the\n    customer one of the returned `deliverable_cities` or an island-wide\n    alternative — do not attempt kapruka_create_order with the same city, it\n    will be rejected. An unknown product_id is silently ignored (no item fields\n    in the result), so check `item_deliverable` is present before relying on it.\n\n    product_id also selects the SAME-DAY rule the checkout applies to that item:\n    vendor-delivered items (restaurant food) can go today until late afternoon;\n    ordinary items move to the next date; ordinary same-day is only possible early\n    in the morning near Colombo. So a check without product_id can differ from one\n    with it — always pass it once an item is chosen. When `available` is false,\n    offer `next_available_date`. Do not interpret the `reason` text (it is the\n    website's wording and may say slots are full when the real cause is the cutoff).\n\n    ECONOMY DELIVERY (cheaper courier, a few days instead of a chosen date) is\n    worked out from the `cart` (and `gift_message`, which you should pass when\n    there is one). When the answer shows an economy option, offer it to the\n    customer as the cheaper choice, quoting its fee, promise wording and\n    \"expected by\" date as given; if they take it, call kapruka_create_order with\n    `delivery.type: \"economy\"` (the order is dated for you). When the answer says\n    the order goes by economy delivery, that is the ONLY option for these items:\n    tell the customer and order with `delivery.type: \"economy\"`. When economy is\n    not shown, do not mention it.\n\n    Perishable codes (CAKE*, FLOWER*, COMBO*) additionally get a freshness\n    warning when the chosen delivery date is more than 1 day out.\n\n    INTERNATIONAL GIFTS (store products from kapruka_gift_country_products): pass\n    product_id or cart (no city needed) and, for Australia / the UAE, `zone`. The\n    answer is that country's delivery: available or not, the fee for the whole order,\n    and the earliest date (3 days ahead; used when delivery_date is omitted).\n\n    Args:\n        params (CheckDeliveryInput):\n            - city (str): Canonical city name (e.g. 'Colombo 03', 'Galle'); not needed for\n              international gift store products\n            - zone (Optional[str]): international gifts in Australia / the UAE\n            - delivery_date (Optional[str]): YYYY-MM-DD; defaults to today (LK time)\n            - product_id (Optional[str]): Check the city against this item's delivery scope\n            - currency (Optional[str]): LKR (default) or USD/GBP/AUD/EUR (charged in USD)\n            - cart (Optional[list]): [{product_id, quantity, icing_text?}] for the exact fee\n            - other_items_total (Optional[float]): LKR value of items not in `cart` (custom cake quote)\n            - gift_message (Optional[str]): the order's gift message, for the economy rule\n            - response_format (str): 'markdown' (default) or 'json'\n\n    Returns:\n        str: Delivery feasibility + fee in the requested format.\n\n        JSON schema:\n        {\n          \"city\": str,\n          \"now\": str,                       # ISO timestamp, Sri Lanka time\n          \"checked_date\": str,              # YYYY-MM-DD\n          \"available\": bool,                # date open AND (if product_id) item deliverable\n          \"delivery_fee\": number,           # what checkout charges (see fee_basis)\n          \"fee_currency\": \"LKR\" | \"USD\",\n          \"fee_basis\": \"cart\" | \"max\" | \"fixed\",  # exact for the cart | LKR without a cart: the most it can be | USD: same for any cart\n          \"fee_items_value\": number,        # LKR item value the fee was computed from (fee_basis=cart)\n          \"fee_cart_error\": str,            # the cart could not be priced (fee falls back to max)\n          \"rate\": number,                   # the city's BASE rate (LKR) — not the checkout fee\n          \"currency\": \"LKR\",\n          \"reason\": str | null,             # date-block message, else \"This item is not delivered to <City>.\"\n          \"next_available_date\": str|null,  # only for date blocks\n          \"item_deliverable\": bool,         # only when product_id resolved to a real product\n          \"deliverable_cities\": [str],      # only when item_deliverable=false (capped at 60)\n          \"perishable_warning\": str | null, # populated when product_id is perishable\n          \"economy\": {                      # only with `cart`\n            \"available\": bool,              # false: say nothing about economy\n            \"forced\": bool,                 # true: economy is the ONLY option\n            \"fee\": number, \"currency\": \"LKR\",\n            \"promise\": str,                 # quote as given\n            \"delivery_date\": str,           # \"expected by\" date; create_order uses it\n            \"saving\": number | null         # vs the standard fee\n          }\n        }\n    ",
    "inputSchema": {
      "$defs": {
        "CheckDeliveryInput": {
          "additionalProperties": false,
          "properties": {
            "city": {
              "anyOf": [
                {
                  "maxLength": 100,
                  "minLength": 2,
                  "type": "string"
                },
                {
                  "type": "null"
                }
              ],
              "default": null,
              "description": "Canonical Sri Lanka city name (use kapruka_list_delivery_cities to find one). Examples: 'Colombo 03', 'Anuradhapura', 'Galle'. Required, except for international gift store products (their country comes from the item).",
              "title": "City"
            },
            "zone": {
              "anyOf": [
                {
                  "maxLength": 60,
                  "type": "string"
                },
                {
                  "type": "null"
                }
              ],
              "default": null,
              "description": "International gifts only: the recipient's zone in Australia or the UAE, from kapruka_gift_countries (e.g. 'Dubai', 'Dandenong').",
              "title": "Zone"
            },
            "delivery_date": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "type": "null"
                }
              ],
              "default": null,
              "description": "Target delivery date in ISO format (YYYY-MM-DD), Sri Lanka time. Omit to check today.",
              "title": "Delivery Date"
            },
            "product_id": {
              "anyOf": [
                {
                  "maxLength": 80,
                  "type": "string"
                },
                {
                  "type": "null"
                }
              ],
              "default": null,
              "description": "Product ID to check the city AGAINST THAT ITEM'S delivery scope. Food, hotel cakes and liquor only reach selected cities — always pass this when a customer names a product and a city, and only promise delivery if `available` is true. Also adds a freshness warning for perishable codes (cake/flower/combo) when the date is >1 day out.",
              "title": "Product Id"
            },
            "currency": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "type": "null"
                }
              ],
              "default": null,
              "description": "The currency the customer will check out in (LKR or USD; GBP/AUD/EUR check out in USD). Decides which delivery fee applies: Sri Lankan customers pay a fee capped by the cart value, overseas customers a fixed USD fee. Default LKR.",
              "title": "Currency"
            },
            "cart": {
              "anyOf": [
                {
                  "items": {
                    "$ref": "#/$defs/DeliveryCartLine"
                  },
                  "maxItems": 30,
                  "type": "array"
                },
                {
                  "type": "null"
                }
              ],
              "default": null,
              "description": "The items the customer is buying (product_id, quantity, optional icing_text) — the same lines you will send to kapruka_create_order. With it the answer gives the EXACT delivery fee checkout will charge; without it, only the most it can be.",
              "title": "Cart"
            },
            "other_items_total": {
              "anyOf": [
                {
                  "minimum": 0,
                  "type": "number"
                },
                {
                  "type": "null"
                }
              ],
              "default": null,
              "description": "LKR value of items not listed in `cart` (e.g. a quoted custom cake's total). Added to the cart value for the fee.",
              "title": "Other Items Total"
            },
            "gift_message": {
              "anyOf": [
                {
                  "maxLength": 300,
                  "type": "string"
                },
                {
                  "type": "null"
                }
              ],
              "default": null,
              "description": "The gift message you will send to kapruka_create_order, if any. Pass it with `cart` so the economy delivery option is worked out the way checkout will.",
              "title": "Gift Message"
            },
            "response_format": {
              "default": "markdown",
              "description": "'markdown' (default) or 'json'",
              "title": "Response Format",
              "type": "string"
            }
          },
          "title": "CheckDeliveryInput",
          "type": "object"
        },
        "DeliveryCartLine": {
          "description": "A catalogue cart line, the same shape kapruka_create_order takes.\n\nCustom cake lines cannot be priced here; pass the quote's total as\n`other_items_total` instead.",
          "properties": {
            "product_id": {
              "maxLength": 50,
              "minLength": 3,
              "pattern": "^[A-Za-z0-9_\\-]+$",
              "title": "Product Id",
              "type": "string"
            },
            "quantity": {
              "default": 1,
              "maximum": 99,
              "minimum": 1,
              "title": "Quantity",
              "type": "integer"
            },
            "icing_text": {
              "anyOf": [
                {
                  "maxLength": 120,
                  "type": "string"
                },
                {
                  "type": "null"
                }
              ],
              "default": null,
              "description": "Set when the cake carries icing text — the checkout adds a small charge for it.",
              "title": "Icing Text"
            }
          },
          "required": [
            "product_id"
          ],
          "title": "DeliveryCartLine",
          "type": "object"
        }
      },
      "properties": {
        "params": {
          "$ref": "#/$defs/CheckDeliveryInput",
          "description": "The params argument for kapruka_check_delivery."
        }
      },
      "required": [
        "params"
      ],
      "title": "kapruka_check_deliveryArguments",
      "type": "object"
    }
  },
  {
    "name": "kapruka_gift_countries",
    "description": "List the countries Kapruka delivers gifts IN (international gift stores).\n\n    Use when the RECIPIENT is outside Sri Lanka — e.g. \"send flowers to my sister in\n    Dubai\", \"a cake for my son in Melbourne\". These gifts are delivered by Kapruka's\n    partner in that country, not shipped from Sri Lanka. They are NOT in\n    kapruka_search_products; list a store with kapruka_gift_country_products.\n\n    For each country: how many gifts are in stock now (0 = nothing can be ordered\n    there right now — say so), the delivery fee (one fee per order, whatever the\n    number of items), and for Australia and the UAE the zones they deliver to —\n    delivery is ONLY to those zones, each with its own fee. The earliest delivery\n    date is 3 days from today (Sri Lanka date).\n\n    Args:\n        params: currency ('LKR' default or 'USD'), response_format.\n\n    Returns:\n        str. JSON: {\"currency\", \"earliest_date\", \"countries\": [{\"country\", \"products_in_stock\",\n        \"delivery_fee\": {\"amount\",\"currency\"}, \"zone_required\": bool,\n        \"zones\": [{\"name\",\"delivery_fee\"}], \"earliest_date\", \"store_url\"}]}\n    ",
    "inputSchema": {
      "$defs": {
        "GiftCountriesInput": {
          "additionalProperties": false,
          "properties": {
            "currency": {
              "default": "LKR",
              "description": "LKR (default) or USD. GBP/AUD/EUR are shown in USD.",
              "title": "Currency",
              "type": "string"
            },
            "response_format": {
              "default": "markdown",
              "description": "'markdown' (default) or 'json'",
              "title": "Response Format",
              "type": "string"
            }
          },
          "title": "GiftCountriesInput",
          "type": "object"
        }
      },
      "properties": {
        "params": {
          "$ref": "#/$defs/GiftCountriesInput",
          "description": "The params argument for kapruka_gift_countries."
        }
      },
      "required": [
        "params"
      ],
      "title": "kapruka_gift_countriesArguments",
      "type": "object"
    }
  },
  {
    "name": "kapruka_gift_country_products",
    "description": "List EVERY gift in stock in one country's store (international gifts), grouped by type.\n\n    The stores are small (tens of products), so this returns the whole store: read it\n    and choose for the customer — there is no keyword search for these products.\n    Prices are exactly what checkout charges for the item (no website discounts apply\n    to these stores); delivery is extra — one fee per order (zone fee in Australia /\n    the UAE), shown at the top. Use the `id` with kapruka_get_product for full detail\n    and with kapruka_create_order (delivery.type \"international_gift\").\n\n    Args:\n        params: country, type (optional filter), currency ('LKR' default or 'USD'),\n            response_format.\n\n    Returns:\n        str. JSON: {\"country\", \"currency\", \"count\", \"delivery\": {country row from\n        kapruka_gift_countries}, \"products\": [{\"id\", \"name\", \"type\", \"summary\",\n        \"price\": {\"amount\",\"currency\"}, \"image_url\", \"url\"}]}\n    ",
    "inputSchema": {
      "$defs": {
        "GiftCountryProductsInput": {
          "additionalProperties": false,
          "properties": {
            "country": {
              "description": "The recipient's country, e.g. 'UAE', 'Australia', 'USA', 'UK', 'Canada' (common names like 'Dubai', 'United States', 'England' also work).",
              "maxLength": 60,
              "minLength": 2,
              "title": "Country",
              "type": "string"
            },
            "type": {
              "anyOf": [
                {
                  "maxLength": 40,
                  "type": "string"
                },
                {
                  "type": "null"
                }
              ],
              "default": null,
              "description": "Optional: only this type, e.g. 'Cakes', 'Flowers', 'Hampers', 'Chocolates'.",
              "title": "Type"
            },
            "currency": {
              "default": "LKR",
              "description": "LKR (default) or USD. GBP/AUD/EUR are shown in USD.",
              "title": "Currency",
              "type": "string"
            },
            "response_format": {
              "default": "markdown",
              "description": "'markdown' (default) or 'json'",
              "title": "Response Format",
              "type": "string"
            }
          },
          "required": [
            "country"
          ],
          "title": "GiftCountryProductsInput",
          "type": "object"
        }
      },
      "properties": {
        "params": {
          "$ref": "#/$defs/GiftCountryProductsInput",
          "description": "The params argument for kapruka_gift_country_products."
        }
      },
      "required": [
        "params"
      ],
      "title": "kapruka_gift_country_productsArguments",
      "type": "object"
    }
  }
];

export const TOOL_NAMES = TOOL_DEFS.map((t) => t.name);

/** Whether `name` belongs to the captured surface. */
export function isKnownTool(name: string): boolean {
  return TOOL_NAMES.includes(name);
}

/* ------------------------------------------------------------------ */
/* Forwarding client                                                   */
/* ------------------------------------------------------------------ */

function errorResult(detail: string): ToolResult {
  return {
    content: [{ type: "text", text: `giftlanka error: ${detail}` }],
    isError: true,
  };
}

function rpcErrorMessage(error: unknown): string {
  if (error !== null && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message !== "") return message;
    return JSON.stringify(error);
  }
  return String(error);
}

/**
 * Read a JSON-RPC response body, tolerating SSE framing.
 * Returns the message whose id matches `expectedId` when
 * present, otherwise the last parseable message, otherwise
 * null when nothing in the body parses.
 */
export function parseRpcBody(
  text: string,
  expectedId?: number,
): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const candidates: Record<string, unknown>[] = [];
  const tryPush = (payload: string): void => {
    try {
      const parsed: unknown = JSON.parse(payload);
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
        candidates.push(parsed as Record<string, unknown>);
      }
    } catch {
      // Not a JSON payload; skip this candidate.
    }
  };
  if (trimmed.includes("data:")) {
    for (const line of trimmed.split("\n")) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const payload = t.slice("data:".length).trim();
      if (payload !== "" && payload !== "[DONE]") tryPush(payload);
    }
  } else {
    tryPush(trimmed);
  }
  if (candidates.length === 0) return null;
  if (expectedId !== undefined) {
    const match = candidates.find((c) => c.id === expectedId);
    if (match !== undefined) return match;
  }
  return candidates[candidates.length - 1];
}

async function defaultFetch(
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
): Promise<FetchResponseLike> {
  return fetch(url, init) as unknown as FetchResponseLike;
}

/**
 * A forwarding client holding a single upstream session,
 * opened lazily on first use and reused from then on
 * (for the process lifetime in the MCP server, or for a
 * single invocation in the CLI).
 */
export class GiftlankaClient {
  private readonly deps: ForwardDeps;
  private sessionId: string | null = null;
  private ready = false;
  private sessionPromise: Promise<void> | null = null;
  private idCounter = 0;

  constructor(deps: ForwardDeps = {}) {
    this.deps = deps;
  }

  private fetchFn(): FetchFn {
    return this.deps.fetchFn ?? defaultFetch;
  }

  private endpointUrl(): string {
    if (this.deps.url && this.deps.url.trim() !== "") return this.deps.url.trim();
    const raw = (this.deps.env ?? process.env).GIFTLANKA_MCP_URL;
    if (raw && raw.trim() !== "") return raw.trim();
    return DEFAULT_ENDPOINT_URL;
  }

  private timeoutMs(): number {
    if (typeof this.deps.timeoutMs === "number" && this.deps.timeoutMs > 0) {
      return this.deps.timeoutMs;
    }
    return DEFAULT_TIMEOUT_MS;
  }

  private nextId(): number {
    this.idCounter += 1;
    return this.idCounter;
  }

  private async post(
    body: unknown,
    withSession: boolean,
  ): Promise<FetchResponseLike> {
    // The registry record declares NO headers on the remote:
    // no Authorization (or any other auth) header is ever sent.
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (withSession && this.sessionId !== null) {
      headers["Mcp-Session-Id"] = this.sessionId;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs());
    try {
      return await this.fetchFn()(this.endpointUrl(), {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private async ensureSession(): Promise<void> {
    if (this.ready) return;
    if (this.sessionPromise === null) {
      this.sessionPromise = (async () => {
        const initId = this.nextId();
        const initRes = await this.post(
          {
            jsonrpc: "2.0",
            id: initId,
            method: "initialize",
            params: {
              protocolVersion: PROTOCOL_VERSION,
              capabilities: {},
              clientInfo: { name: "giftlanka", version: VERSION },
            },
          },
          false,
        );
        const sessionId = initRes.headers.get("mcp-session-id");
        if (sessionId) this.sessionId = sessionId;
        const initText = await initRes.text();
        const initParsed = parseRpcBody(initText, initId);
        if (initParsed !== null && initParsed.error) {
          throw new Error(rpcErrorMessage(initParsed.error));
        }
        if (initRes.status < 200 || initRes.status >= 300) {
          throw new Error(`HTTP ${initRes.status}`);
        }
        if (initParsed === null && initText.trim() !== "") {
          throw new Error("malformed response");
        }
        const initializedRes = await this.post(
          { jsonrpc: "2.0", method: "notifications/initialized" },
          true,
        );
        try {
          await initializedRes.text();
        } catch {
          // Nothing needed from the notification response body.
        }
        this.ready = true;
      })();
    }
    try {
      await this.sessionPromise;
    } catch (err) {
      this.sessionPromise = null;
      this.sessionId = null;
      throw err;
    }
  }

  /** Forward one tool call; upstream failures come back as isError results. */
  async callTool(name: string, args: ToolArgs): Promise<ToolResult> {
    try {
      await this.ensureSession();
    } catch (err) {
      return errorResult(err instanceof Error ? err.message : String(err));
    }

    const callId = this.nextId();
    let callRes: FetchResponseLike;
    try {
      callRes = await this.post(
        {
          jsonrpc: "2.0",
          id: callId,
          method: "tools/call",
          params: { name, arguments: args ?? {} },
        },
        true,
      );
    } catch (err) {
      return errorResult(
        `request failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const parsed = parseRpcBody(await callRes.text(), callId);
    if (parsed !== null && parsed.error) {
      return errorResult(rpcErrorMessage(parsed.error));
    }
    if (callRes.status < 200 || callRes.status >= 300) {
      return errorResult(`HTTP ${callRes.status}`);
    }
    if (parsed === null) return errorResult("malformed response");
    const result = parsed.result as ToolResult | undefined;
    if (result === undefined || result === null || typeof result !== "object") {
      return errorResult("malformed response");
    }
    // Hand the upstream result back exactly as received.
    return result;
  }
}

/** Build a forwarding client; tests inject a fake fetch and env through deps. */
export function createClient(deps: ForwardDeps = {}): GiftlankaClient {
  return new GiftlankaClient(deps);
}

/** One-shot helper: a fresh client for a single call (the CLI path). */
export async function callTool(
  name: string,
  args: ToolArgs,
  deps: ForwardDeps = {},
): Promise<ToolResult> {
  return new GiftlankaClient(deps).callTool(name, args);
}
