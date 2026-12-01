# Milestone 3 requirements audit

## Audit scope and evidence

The supplied `m3 description.pdf`, `Database.sql`, and application source were reviewed. The source review checked route/page coverage, database object names and parameters against the SQL definitions, session-derived identity, validation and messages, and navigation wiring. This is a source audit; it is not evidence that SQL operations succeeded against a running database.

The React client production build passed. All 10 automated backend tests passed. Those tests cover authentication/role middleware and rejection of unauthenticated, non-admin, and Zone Admin requests to Super Admin routes. No browser end-to-end tests or database-backed workflow tests were run.

## Requirements coverage by component

| PDF scope | Application pages and API | Database objects present in the calls |
| --- | --- | --- |
| General: start/login/register/home/logout/session | `StartPage`, `AuthPage`, `AuthContext`, `ProtectedRoute`, `AppLayout`; `/api/auth/*` | `Customer_Register`, `Partner_Register`, `Rider_Register`, role login functions, `h_GetUserId`, profile helpers |
| Admin accounts/governance | `AdminWorkspace` home, approvals, businesses, customers/vouchers, Super Admin; `/api/admin/*` | `h_AdminProfile`, `PendingBusinessApprovals`, `Approve_Business`, `Reject_Business`, `allBusinessProfiles`, `h_SuspendedBusinesses`, `Suspend_Business`, `Reinstate_Business`, `Create_Admin`, `Assign_Admin_Zone`, `ActiveVouchers`, `Issue_Voucher`, `h_CustomerList`, `h_BlacklistedCustomers`, `Blacklist_Customer`, `Lift_Customer_Blacklist`, `h_AdminCanManageBusiness`, `h_AdminCanManageCustomer` |
| Admin zones/insights | `AdminWorkspace` zones and insights; `/api/admin/zones`, `/api/admin/insights/*` | `h_ZoneList`, `Platform_Health_Snapshot`, `Reconcile_Order_Totals`, `BusinessesPerZone`, `ZoneOrderReport`, `ZoneDeliveryPerformance` (for customer estimates), `Daily_Revenue_Report`, `TopRiders`, `RiderPerformanceSummary`, `TopSellingProducts`, `BusinessRatingsSummary`; `Team_ZoneDeliveryPerformanceForPeriod` for date-filtered admin delivery speed |
| Partner | `PartnerWorkspace` business, products, performance; `/api/partner/*` | `h_MyBusiness`, `h_BusinessPhones`, `h_MyProducts`, `Register_Business`, `Update_Business_Info`, `Upsert_Product`, `Toggle_Product_Status`, `Set_Product_Promotion`, `BusinessSalesReport`, `BusinessFeedbackOverview` |
| Rider | `RiderWorkspace` home, deliveries, performance; `/api/rider/*` | `h_RiderProfile`, `Set_Rider_Availability`, `My_Active_Deliveries`, `Mark_Picked_Up`, `Mark_Delivered`, `My_Earnings`, `My_Rating_Summary`, `My_Delivery_History` |
| Customer account, addresses, cards, cart/checkout | `CustomerWorkspace` home, addresses, cards, cart; `/api/customer/*` | `h_CustomerProfile`, `h_ZoneList`, `h_MyAddresses`, `Add_Customer_Address`, `Update_Delete_Customer_Address`, `Change_Active_Address`, `h_MyCards`, `Add_Card`, `h_MyActiveCart`, `h_CartItems`, `h_MyVouchers`, `Create_Cart`, `Add_To_Cart`, `Remove_From_Cart`, `Calculate_Voucher_Discount`, `Checkout_Cart` |
| Customer browsing, favorites, orders/feedback | `CustomerWorkspace` browse, favorites, orders; `/api/customer/*` | `Search_Platform`, `Nearby_Businesses_By_Category`, `h_BusinessDetails`, `h_BusinessProducts`, `BusinessRatingsSummary`, `Toggle_Favorite`, `My_Favorites`, `Recommended_Products`, `My_Order_History`, `h_OrderSubOrders`, `ZoneDeliveryPerformance`, `Cancel_Order`, `Reorder`, `Submit_Feedback`, `Rate_Rider` |

The routes use bound SQL parameters for values; procedure names and query structure are fixed in server code. The request identity is read from the authenticated session. Partner products/business, rider operations, customer records, and customer order actions are scoped using session identity and/or ownership checks. SQL exceptions are logged server-side and translated to generic client messages. Procedure return codes are mapped to user-facing messages in the route handlers; the client does not display SQL errors or bare numeric return codes.

The interface includes required-field and type constraints, server-side validation, masked password inputs, 11-digit phone constraints, and last-four-only saved card display. Confirmations are present for address deletion, order cancellation, business rejection/suspension, blacklisting, voucher/admin/zone creation, card saving, feedback/rating submission, and delivery completion. Super Admin controls are hidden in the Zone Admin interface and guarded on the server.

## Audit fixes made

- Fixed the customer ETA query to select and match `zone_name`, which its matching logic needs. Added a fallback to the business delivery estimate if the historical view has no observations.
- Added `team_helpers.sql` with a date-filtered zone delivery performance function. The supplied view has no date parameter, but the PDF asks for zone comparison over a chosen period. Existing objects are unchanged.
- Used `h_AdminCanManageBusiness` and `h_AdminCanManageCustomer` to avoid offering Zone Admin actions outside their database-defined scope.
- Added browser constraints for phone/date fields, confirmations for non-reversible operations, and cleared stale customer success messages before a new operation.
- Added `README.md` with SQL setup order, environment configuration, run commands, and read-only API/database checks.

## Not verified / required before submission

No SQL environment variables are set and `server/.env` does not exist. A read-only `sqlcmd` attempt using Windows authentication could not connect to `localhost` (the SQL Server instance was unavailable or inaccessible). Therefore none of the stored procedure/function/view calls, SQL parameter bindings, helper creation, seeded login, or database-backed return-code branches has been verified against a live database. The new helper script has also not been executed.

The browser workflows and visual behavior have not been exercised in a browser. A successful Vite build proves that the client bundles, not that every button/API workflow works at runtime. Configure SQL Server per `README.md`, run `team_helpers.sql`, then exercise each workflow using the seeded accounts before claiming runtime completion.
