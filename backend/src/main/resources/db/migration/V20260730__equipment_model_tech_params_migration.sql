-- P1：将 equipment_model.tech_params JSON 迁移到 equipment_model_param 中间表
-- 说明：本脚本仅迁移有效的 JSON 对象；无法解析或已存在结构化参数的型号跳过

DELIMITER $$

DROP PROCEDURE IF EXISTS `migrate_equipment_model_tech_params`$$

CREATE PROCEDURE `migrate_equipment_model_tech_params`()
BEGIN
    DECLARE done INT DEFAULT FALSE;
    DECLARE v_id BIGINT;
    DECLARE v_json TEXT;
    DECLARE v_key VARCHAR(100);
    DECLARE v_val VARCHAR(500);
    DECLARE v_idx INT DEFAULT 0;
    DECLARE v_keys JSON;
    DECLARE v_len INT DEFAULT 0;

    DECLARE cur CURSOR FOR
        SELECT id, tech_params
        FROM equipment_model
        WHERE JSON_VALID(tech_params) = 1
          AND tech_params IS NOT NULL
          AND tech_params NOT IN ('', '{}', '[]')
          AND id NOT IN (SELECT model_id FROM equipment_model_param GROUP BY model_id);

    DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = TRUE;

    OPEN cur;
    read_loop: LOOP
        FETCH cur INTO v_id, v_json;
        IF done THEN LEAVE read_loop; END IF;

        SET v_keys = JSON_KEYS(v_json);
        SET v_len = JSON_LENGTH(v_keys);
        SET v_idx = 0;

        WHILE v_idx < v_len DO
            SET v_key = JSON_UNQUOTE(JSON_EXTRACT(v_keys, CONCAT('$[', v_idx, ']')));
            SET v_val = JSON_UNQUOTE(JSON_EXTRACT(v_json, CONCAT('$.', v_key)));

            INSERT INTO equipment_model_param (model_id, param_key, param_value, param_type, sort_order)
            VALUES (v_id, v_key, v_val, 'text', v_idx + 1)
            ON DUPLICATE KEY UPDATE param_value = VALUES(param_value);

            SET v_idx = v_idx + 1;
        END WHILE;

    END LOOP;
    CLOSE cur;
END$$

DELIMITER ;

CALL `migrate_equipment_model_tech_params`();
DROP PROCEDURE IF EXISTS `migrate_equipment_model_tech_params`;
