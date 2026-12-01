-- Run this file once after Database.sql and seed_data.sql.
-- Update the database name below if a different team database was created.
USE LocalDeliveryMarketplace_Team_00;
GO

-- The supplied ZoneDeliveryPerformance view is all-time. Milestone 3 asks for
-- zone delivery speed over a selected reporting period, so this helper applies
-- the date range while preserving the delivered-order aggregation.
CREATE FUNCTION dbo.Team_ZoneDeliveryPerformanceForPeriod
(
    @from_date DATE,
    @to_date DATE
)
RETURNS TABLE
AS
RETURN
(
    SELECT z.zone_id,
           z.zone_name,
           COUNT(x.delivery_id) AS delivery_count,
           CAST(AVG(x.tracking_time * 1.0) AS DECIMAL(10,2)) AS avg_tracking_time
    FROM dbo.Zone z
    LEFT JOIN
    (
        SELECT d.delivery_id,
               d.tracking_time,
               o.zone_id
        FROM dbo.Delivery d
        INNER JOIN dbo.SubOrder s ON s.suborder_id = d.suborder_id
        INNER JOIN dbo.Orders o ON o.order_id = s.order_id
        WHERE s.status = 'Delivered'
          AND d.delivered_at >= @from_date
          AND d.delivered_at < DATEADD(DAY, 1, @to_date)
    ) x ON x.zone_id = z.zone_id
    WHERE @from_date <= @to_date
    GROUP BY z.zone_id, z.zone_name
);
GO
