import * as migration_20261118_122202_initial from './20261118_122202_initial';
import * as migration_20261118_123422_website_cms from './20261118_123422_website_cms';
import * as migration_20261118_130550_admin_names_and_media from './20261118_130550_admin_names_and_media';
import * as migration_20261118_155018_internal_links from './20261118_155018_internal_links';
import * as migration_20261118_162225_home_hero_artwork from './20261118_162225_home_hero_artwork';
import * as migration_20261118_165720_rheivo_home_content from './20261118_165720_rheivo_home_content';
import * as migration_20261119_000001_dynamic_footer_brand from './20261119_000001_dynamic_footer_brand';
import * as migration_20261120_000001_customer_auth_limits from './20261120_000001_customer_auth_limits';
import * as migration_20261120_113759_optional_customer_company from './20261120_113759_optional_customer_company';
import * as migration_20261120_140000_customer_mfa from './20261120_140000_customer_mfa';
import * as migration_20261120_140001_customer_session_grants from './20261120_140001_customer_session_grants';
import * as migration_20261120_153646_shop_ordering from './20261120_153646_shop_ordering';
import * as migration_20261120_154407_shop_orders from './20261120_154407_shop_orders';
import * as migration_20261123_092611_service_hero_features from './20261123_092611_service_hero_features';
import * as migration_20261125_160133_add_service_maintenance_price from './20261125_160133_add_service_maintenance_price';
import * as migration_20261125_161513_order_maintenance_plans from './20261125_161513_order_maintenance_plans';
import * as migration_20261125_161955_service_highlight_images from './20261125_161955_service_highlight_images';
import * as migration_20261125_163140_seed_service_highlight_artwork from './20261125_163140_seed_service_highlight_artwork';
import * as migration_20261125_213257_order_questions from './20261125_213257_order_questions';
import * as migration_20261128_194558_quote_requests_and_bills from './20261128_194558_quote_requests_and_bills';
import * as migration_20261129_192347_bill_vat_choices from './20261129_192347_bill_vat_choices';
import * as migration_20261130_082339_form_submissions from './20261130_082339_form_submissions';
import * as migration_20261130_083713_contact_reply_templates from './20261130_083713_contact_reply_templates';
import * as migration_20261130_150410_home_portfolio from './20261130_150410_home_portfolio';
import * as migration_20261130_215808_portfolio_video from './20261130_215808_portfolio_video';
import * as migration_20261201_145146_maintenance_subscriptions from './20261201_145146_maintenance_subscriptions';
import * as migration_20261201_153225_standalone_maintenance from './20261201_153225_standalone_maintenance';
import * as migration_20261201_170252_project_maintenance_and_checkout from './20261201_170252_project_maintenance_and_checkout';
import * as migration_20261201_193843_maintenance_offers from './20261201_193843_maintenance_offers';
import * as migration_20261201_200715_order_project_labels from './20261201_200715_order_project_labels';
import * as migration_20261201_225716_quote_projects from './20261201_225716_quote_projects';
import * as migration_20261202_112028_service_visibility from './20261202_112028_service_visibility';
import * as migration_20261202_120000_e_invoice_pricing from './20261202_120000_e_invoice_pricing';
import * as migration_20261202_130000_service_language_and_theme_extras from './20261202_130000_service_language_and_theme_extras';
import * as migration_20261202_140000_project_hosting_billing from './20261202_140000_project_hosting_billing';
import * as migration_20261207_155518_discount_codes from './20261207_155518_discount_codes';
import * as migration_20261207_171150_invoices from './20261207_171150_invoices';
import * as migration_20261215_193831_guides from './20261215_193831_guides';
import * as migration_20261218_235500_home_selling_points from './20261218_235500_home_selling_points';
import * as migration_20261219_001500_portfolio_case_studies from './20261219_001500_portfolio_case_studies';
import * as migration_20261219_002000_portfolio_real_projects from './20261219_002000_portfolio_real_projects';
import * as migration_20261219_010000_home_process_flow from './20261219_010000_home_process_flow';
import * as migration_20261219_020000_home_audience_list from './20261219_020000_home_audience_list';
import * as migration_20261219_030000_services_overview_open_layout from './20261219_030000_services_overview_open_layout';
import * as migration_20261219_040000_service_pages_open_layout from './20261219_040000_service_pages_open_layout';
import * as migration_20261219_125427_enquiry_drafts from './20261219_125427_enquiry_drafts';
import * as migration_20261219_143000_portfolio_enquiry_assistant from './20261219_143000_portfolio_enquiry_assistant';
import * as migration_20261220_010603_customer_messages from './20261220_010603_customer_messages';
import * as migration_20261220_114033_live_preview_autosave from './20261220_114033_live_preview_autosave';
import * as migration_20261221_155431_media_storage_prefix from './20261221_155431_media_storage_prefix';
import * as migration_20261221_180000_portfolio_taxful from './20261221_180000_portfolio_taxful';
import * as migration_20261222_151445_service_show_in_hero from './20261222_151445_service_show_in_hero';
import * as migration_20261222_160000_chat_assistants_only from './20261222_160000_chat_assistants_only';
import * as migration_20261222_170000_ai_starter_package from './20261222_170000_ai_starter_package';
import * as migration_20261222_180000_working_language from './20261222_180000_working_language';
import * as migration_20261222_190000_message_contact from './20261222_190000_message_contact';
import * as migration_20261231_144917_security_log_and_switches from './20261231_144917_security_log_and_switches';
import * as migration_20261231_150000_admin_mfa from './20261231_150000_admin_mfa';
import * as migration_20270102_105705_products from './20270102_105705_products';
import * as migration_20270102_114416_product_orders from './20270102_114416_product_orders';
import * as migration_20270102_120000_products_content from './20270102_120000_products_content';
import * as migration_20270102_130000_product_orders_content from './20270102_130000_product_orders_content';
import * as migration_20270102_150000_try_on_prices from './20270102_150000_try_on_prices';

export const migrations = [
  {
    up: migration_20261118_122202_initial.up,
    down: migration_20261118_122202_initial.down,
    name: '20261118_122202_initial',
  },
  {
    up: migration_20261118_123422_website_cms.up,
    down: migration_20261118_123422_website_cms.down,
    name: '20261118_123422_website_cms',
  },
  {
    up: migration_20261118_130550_admin_names_and_media.up,
    down: migration_20261118_130550_admin_names_and_media.down,
    name: '20261118_130550_admin_names_and_media',
  },
  {
    up: migration_20261118_155018_internal_links.up,
    down: migration_20261118_155018_internal_links.down,
    name: '20261118_155018_internal_links',
  },
  {
    up: migration_20261118_162225_home_hero_artwork.up,
    down: migration_20261118_162225_home_hero_artwork.down,
    name: '20261118_162225_home_hero_artwork',
  },
  {
    up: migration_20261118_165720_rheivo_home_content.up,
    down: migration_20261118_165720_rheivo_home_content.down,
    name: '20261118_165720_rheivo_home_content',
  },
  {
    up: migration_20261119_000001_dynamic_footer_brand.up,
    down: migration_20261119_000001_dynamic_footer_brand.down,
    name: '20261119_000001_dynamic_footer_brand',
  },
  {
    up: migration_20261120_000001_customer_auth_limits.up,
    down: migration_20261120_000001_customer_auth_limits.down,
    name: '20261120_000001_customer_auth_limits',
  },
  {
    up: migration_20261120_113759_optional_customer_company.up,
    down: migration_20261120_113759_optional_customer_company.down,
    name: '20261120_113759_optional_customer_company',
  },
  {
    up: migration_20261120_140000_customer_mfa.up,
    down: migration_20261120_140000_customer_mfa.down,
    name: '20261120_140000_customer_mfa',
  },
  {
    up: migration_20261120_140001_customer_session_grants.up,
    down: migration_20261120_140001_customer_session_grants.down,
    name: '20261120_140001_customer_session_grants',
  },
  {
    up: migration_20261120_153646_shop_ordering.up,
    down: migration_20261120_153646_shop_ordering.down,
    name: '20261120_153646_shop_ordering',
  },
  {
    up: migration_20261120_154407_shop_orders.up,
    down: migration_20261120_154407_shop_orders.down,
    name: '20261120_154407_shop_orders',
  },
  {
    up: migration_20261123_092611_service_hero_features.up,
    down: migration_20261123_092611_service_hero_features.down,
    name: '20261123_092611_service_hero_features',
  },
  {
    up: migration_20261125_160133_add_service_maintenance_price.up,
    down: migration_20261125_160133_add_service_maintenance_price.down,
    name: '20261125_160133_add_service_maintenance_price',
  },
  {
    up: migration_20261125_161513_order_maintenance_plans.up,
    down: migration_20261125_161513_order_maintenance_plans.down,
    name: '20261125_161513_order_maintenance_plans',
  },
  {
    up: migration_20261125_161955_service_highlight_images.up,
    down: migration_20261125_161955_service_highlight_images.down,
    name: '20261125_161955_service_highlight_images',
  },
  {
    up: migration_20261125_163140_seed_service_highlight_artwork.up,
    down: migration_20261125_163140_seed_service_highlight_artwork.down,
    name: '20261125_163140_seed_service_highlight_artwork',
  },
  {
    up: migration_20261125_213257_order_questions.up,
    down: migration_20261125_213257_order_questions.down,
    name: '20261125_213257_order_questions',
  },
  {
    up: migration_20261128_194558_quote_requests_and_bills.up,
    down: migration_20261128_194558_quote_requests_and_bills.down,
    name: '20261128_194558_quote_requests_and_bills',
  },
  {
    up: migration_20261129_192347_bill_vat_choices.up,
    down: migration_20261129_192347_bill_vat_choices.down,
    name: '20261129_192347_bill_vat_choices',
  },
  {
    up: migration_20261130_082339_form_submissions.up,
    down: migration_20261130_082339_form_submissions.down,
    name: '20261130_082339_form_submissions',
  },
  {
    up: migration_20261130_083713_contact_reply_templates.up,
    down: migration_20261130_083713_contact_reply_templates.down,
    name: '20261130_083713_contact_reply_templates',
  },
  {
    up: migration_20261130_150410_home_portfolio.up,
    down: migration_20261130_150410_home_portfolio.down,
    name: '20261130_150410_home_portfolio',
  },
  {
    up: migration_20261130_215808_portfolio_video.up,
    down: migration_20261130_215808_portfolio_video.down,
    name: '20261130_215808_portfolio_video',
  },
  {
    up: migration_20261201_145146_maintenance_subscriptions.up,
    down: migration_20261201_145146_maintenance_subscriptions.down,
    name: '20261201_145146_maintenance_subscriptions',
  },
  {
    up: migration_20261201_153225_standalone_maintenance.up,
    down: migration_20261201_153225_standalone_maintenance.down,
    name: '20261201_153225_standalone_maintenance',
  },
  {
    up: migration_20261201_170252_project_maintenance_and_checkout.up,
    down: migration_20261201_170252_project_maintenance_and_checkout.down,
    name: '20261201_170252_project_maintenance_and_checkout',
  },
  {
    up: migration_20261201_193843_maintenance_offers.up,
    down: migration_20261201_193843_maintenance_offers.down,
    name: '20261201_193843_maintenance_offers',
  },
  {
    up: migration_20261201_200715_order_project_labels.up,
    down: migration_20261201_200715_order_project_labels.down,
    name: '20261201_200715_order_project_labels',
  },
  {
    up: migration_20261201_225716_quote_projects.up,
    down: migration_20261201_225716_quote_projects.down,
    name: '20261201_225716_quote_projects',
  },
  {
    up: migration_20261202_112028_service_visibility.up,
    down: migration_20261202_112028_service_visibility.down,
    name: '20261202_112028_service_visibility',
  },
  {
    up: migration_20261202_120000_e_invoice_pricing.up,
    down: migration_20261202_120000_e_invoice_pricing.down,
    name: '20261202_120000_e_invoice_pricing',
  },
  {
    up: migration_20261202_130000_service_language_and_theme_extras.up,
    down: migration_20261202_130000_service_language_and_theme_extras.down,
    name: '20261202_130000_service_language_and_theme_extras',
  },
  {
    up: migration_20261202_140000_project_hosting_billing.up,
    down: migration_20261202_140000_project_hosting_billing.down,
    name: '20261202_140000_project_hosting_billing',
  },
  {
    up: migration_20261207_155518_discount_codes.up,
    down: migration_20261207_155518_discount_codes.down,
    name: '20261207_155518_discount_codes',
  },
  {
    up: migration_20261207_171150_invoices.up,
    down: migration_20261207_171150_invoices.down,
    name: '20261207_171150_invoices',
  },
  {
    up: migration_20261215_193831_guides.up,
    down: migration_20261215_193831_guides.down,
    name: '20261215_193831_guides',
  },
  {
    up: migration_20261218_235500_home_selling_points.up,
    down: migration_20261218_235500_home_selling_points.down,
    name: '20261218_235500_home_selling_points',
  },
  {
    up: migration_20261219_001500_portfolio_case_studies.up,
    down: migration_20261219_001500_portfolio_case_studies.down,
    name: '20261219_001500_portfolio_case_studies',
  },
  {
    up: migration_20261219_002000_portfolio_real_projects.up,
    down: migration_20261219_002000_portfolio_real_projects.down,
    name: '20261219_002000_portfolio_real_projects',
  },
  {
    up: migration_20261219_010000_home_process_flow.up,
    down: migration_20261219_010000_home_process_flow.down,
    name: '20261219_010000_home_process_flow',
  },
  {
    up: migration_20261219_020000_home_audience_list.up,
    down: migration_20261219_020000_home_audience_list.down,
    name: '20261219_020000_home_audience_list',
  },
  {
    up: migration_20261219_030000_services_overview_open_layout.up,
    down: migration_20261219_030000_services_overview_open_layout.down,
    name: '20261219_030000_services_overview_open_layout',
  },
  {
    up: migration_20261219_040000_service_pages_open_layout.up,
    down: migration_20261219_040000_service_pages_open_layout.down,
    name: '20261219_040000_service_pages_open_layout',
  },
  {
    up: migration_20261219_125427_enquiry_drafts.up,
    down: migration_20261219_125427_enquiry_drafts.down,
    name: '20261219_125427_enquiry_drafts',
  },
  {
    up: migration_20261219_143000_portfolio_enquiry_assistant.up,
    down: migration_20261219_143000_portfolio_enquiry_assistant.down,
    name: '20261219_143000_portfolio_enquiry_assistant',
  },
  {
    up: migration_20261220_010603_customer_messages.up,
    down: migration_20261220_010603_customer_messages.down,
    name: '20261220_010603_customer_messages',
  },
  {
    up: migration_20261220_114033_live_preview_autosave.up,
    down: migration_20261220_114033_live_preview_autosave.down,
    name: '20261220_114033_live_preview_autosave',
  },
  {
    up: migration_20261221_155431_media_storage_prefix.up,
    down: migration_20261221_155431_media_storage_prefix.down,
    name: '20261221_155431_media_storage_prefix',
  },
  {
    up: migration_20261221_180000_portfolio_taxful.up,
    down: migration_20261221_180000_portfolio_taxful.down,
    name: '20261221_180000_portfolio_taxful',
  },
  {
    up: migration_20261222_151445_service_show_in_hero.up,
    down: migration_20261222_151445_service_show_in_hero.down,
    name: '20261222_151445_service_show_in_hero',
  },
  {
    up: migration_20261222_160000_chat_assistants_only.up,
    down: migration_20261222_160000_chat_assistants_only.down,
    name: '20261222_160000_chat_assistants_only',
  },
  {
    up: migration_20261222_170000_ai_starter_package.up,
    down: migration_20261222_170000_ai_starter_package.down,
    name: '20261222_170000_ai_starter_package',
  },
  {
    up: migration_20261222_180000_working_language.up,
    down: migration_20261222_180000_working_language.down,
    name: '20261222_180000_working_language',
  },
  {
    up: migration_20261222_190000_message_contact.up,
    down: migration_20261222_190000_message_contact.down,
    name: '20261222_190000_message_contact',
  },
  {
    up: migration_20261231_144917_security_log_and_switches.up,
    down: migration_20261231_144917_security_log_and_switches.down,
    name: '20261231_144917_security_log_and_switches',
  },
  {
    up: migration_20261231_150000_admin_mfa.up,
    down: migration_20261231_150000_admin_mfa.down,
    name: '20261231_150000_admin_mfa',
  },
  {
    up: migration_20270102_105705_products.up,
    down: migration_20270102_105705_products.down,
    name: '20270102_105705_products',
  },
  {
    up: migration_20270102_114416_product_orders.up,
    down: migration_20270102_114416_product_orders.down,
    name: '20270102_114416_product_orders',
  },
  {
    up: migration_20270102_120000_products_content.up,
    down: migration_20270102_120000_products_content.down,
    name: '20270102_120000_products_content'
  },
  {
    up: migration_20270102_130000_product_orders_content.up,
    down: migration_20270102_130000_product_orders_content.down,
    name: '20270102_130000_product_orders_content'
  },
  {
    up: migration_20270102_150000_try_on_prices.up,
    down: migration_20270102_150000_try_on_prices.down,
    name: '20270102_150000_try_on_prices'
  },
];
