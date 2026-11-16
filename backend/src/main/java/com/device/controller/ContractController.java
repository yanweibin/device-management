package com.device.controller;

import com.device.common.Result;
import com.device.dto.ContractDTO;
import com.device.service.ContractService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.ResponseEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.Map;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import jakarta.validation.Valid;

@Tag(name = "合同管理")
@RestController
@RequestMapping("/contract")
@RequiredArgsConstructor
public class ContractController {

    private final ContractService contractService;

    @GetMapping("/{id}")
    public Result<Map<String, Object>> detail(@PathVariable Long id) {
        return Result.ok(contractService.getDetail(id));
    }

    @GetMapping
    public Result<?> list(@RequestParam(required = false) String keyword) {
        return Result.ok(contractService.list(keyword));
    }

    @PostMapping
    public Result<Void> create(@Valid @RequestBody ContractDTO dto) {
        contractService.create(dto);
        return Result.ok();
    }

    @PutMapping("/{id}")
    public Result<Void> update(@PathVariable Long id, @Valid @RequestBody ContractDTO dto) {
        contractService.update(id, dto);
        return Result.ok();
    }

    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Long id) {
        contractService.delete(id);
        return Result.ok();
    }

    @PutMapping("/attachment/{id}/rename")
    public Result<Void> renameAttachment(@PathVariable Long id, @RequestBody Map<String, String> body) {
        contractService.renameAttachment(id, body.get("newName"));
        return Result.ok();
    }

    @GetMapping("/export")
    public ResponseEntity<byte[]> exportList(@RequestParam(required = false) String keyword) {
        byte[] data = contractService.exportContractList(keyword);
        String filename = URLEncoder.encode("合同清单.xlsx", StandardCharsets.UTF_8).replace("+", "%20");
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename*=UTF-8''" + filename)
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .body(data);
    }
}
