package com.master_thesis.maturity_assessment.memberimports;

import com.master_thesis.maturity_assessment.auth.dto.CreateUserRequest;
import com.master_thesis.maturity_assessment.config.CodedResponseStatusException;
import jakarta.validation.Validator;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;
import java.io.*;
import java.security.*;
import java.util.*;
import static com.master_thesis.maturity_assessment.memberimports.ImportContracts.*;

@Component @RequiredArgsConstructor
public class MemberWorkbookParser {
    private final Validator validator;
    @Value("${app.member-imports.max-rows:1000}") private int maxRows=1000;
    @Value("${app.member-imports.max-bytes:5242880}") private long maxBytes=5242880;
    public Workbook parse(MultipartFile file) {
        if(file==null || file.isEmpty() || file.getOriginalFilename()==null || !file.getOriginalFilename().toLowerCase(Locale.ROOT).endsWith(".xlsx")) throw invalid();
        if(file.getSize()>maxBytes) throw new CodedResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE,"IMPORT_FILE_TOO_LARGE","Workbook exceeds the import limit.");
        try {
            byte[] data;
            try(var source=file.getInputStream()){data=source.readNBytes((int)Math.min(maxBytes+1,Integer.MAX_VALUE));}
            if(data.length>maxBytes) throw new CodedResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE,"IMPORT_FILE_TOO_LARGE","Workbook exceeds the import limit.");
            // XSSFWorkbook validates OOXML content; retain POI's zip-bomb/archive protections.
            try(var book=new XSSFWorkbook(new ByteArrayInputStream(data))) {
                if(book.getNumberOfSheets()!=1 || !book.getSheetName(0).equals("Members") || !book.getExternalLinksTable().isEmpty()) throw invalid();
                Sheet sheet=book.getSheetAt(0);org.apache.poi.ss.usermodel.Row header=sheet.getRow(0);
                if(header==null) throw invalid();
                Map<String,Integer> columns=new HashMap<>();
                for(Cell cell:header) {
                    if(cell.getCellType()!=CellType.STRING && cell.getCellType()!=CellType.BLANK) throw invalid();
                    String key=text(cell).trim().toLowerCase(Locale.ROOT);
                    if(!key.isEmpty() && columns.putIfAbsent(key,cell.getColumnIndex())!=null) throw invalid();
                }
                if(!columns.keySet().containsAll(List.of("name","email","is_admin"))) throw invalid();
                List<Row> rows=new ArrayList<>();
                for(org.apache.poi.ss.usermodel.Row source:sheet) {
                    if(source.getRowNum()==0)continue;
                    boolean blank=true; for(Cell cell:source)if(cell.getCellType()!=CellType.BLANK && !text(cell).isBlank()){blank=false;break;}
                    if(blank)continue;
                    if(rows.size()>=maxRows)throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST,"IMPORT_TOO_MANY_ROWS","Too many workbook rows.");
                    List<String> errors=new ArrayList<>();
                    Cell nameCell=source.getCell(columns.get("name")),emailCell=source.getCell(columns.get("email")),adminCell=source.getCell(columns.get("is_admin"));
                    for(Cell cell:Arrays.asList(nameCell,emailCell,adminCell)) if(cell!=null && cell.getCellType()==CellType.FORMULA)errors.add("FORMULA_NOT_ALLOWED");
                    String name=text(nameCell).trim(), email=text(emailCell).trim().toLowerCase(Locale.ROOT), flag=text(adminCell).trim().toLowerCase(Locale.ROOT);
                    CreateUserRequest validation=new CreateUserRequest(); validation.setName(name);validation.setEmail(email);validation.setOrganizationId(1L);
                    for(var issue:validator.validate(validation)) {
                        if(issue.getPropertyPath().toString().equals("name")) errors.add("INVALID_NAME");
                        if(issue.getPropertyPath().toString().equals("email"))errors.add("INVALID_EMAIL");
                    }
                    if(nameCell!=null && nameCell.getCellType()!=CellType.STRING)errors.add("INVALID_NAME");
                    if(emailCell!=null && emailCell.getCellType()!=CellType.STRING)errors.add("INVALID_EMAIL");
                    if(!List.of("","true","false","0","1").contains(flag))errors.add("INVALID_BOOLEAN");
                    errors=errors.stream().distinct().toList();
                    // Invalid long values are represented by errors; do not exceed persistence limits.
                    rows.add(new Row(source.getRowNum()+1,limit(name),limit(email),flag.equals("true")||flag.equals("1"),"CREATE",errors,errors,null,null,null,null,null));
                }
                return new Workbook(rows,rows.isEmpty()?List.of("NO_ROWS"):List.of(),HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(data)));
            }
        } catch(CodedResponseStatusException e){throw e;}catch(Exception e){throw invalid();}
    }
    private String limit(String value){return value.length()>255?value.substring(0,255):value;}
    private String text(Cell cell) {
        if(cell==null)return "";
        return switch(cell.getCellType()) {
            case STRING -> cell.getStringCellValue();
            case BOOLEAN -> Boolean.toString(cell.getBooleanCellValue());
            case NUMERIC -> cell.getNumericCellValue()==0 ? "0" : cell.getNumericCellValue()==1 ? "1" : Double.toString(cell.getNumericCellValue());
            case BLANK -> "";
            default -> "#INVALID";
        };
    }
    private CodedResponseStatusException invalid(){return new CodedResponseStatusException(HttpStatus.BAD_REQUEST,"IMPORT_WORKBOOK_INVALID","Use the Members XLSX template with unique name, email and is_admin headers.");}
    public byte[] template() {
        try(var book=new XSSFWorkbook();var out=new ByteArrayOutputStream()) {
            var sheet=book.createSheet("Members");var row=sheet.createRow(0);String[] headers={"name","email","is_admin"};
            for(int i=0;i<headers.length;i++){row.createCell(i).setCellValue(headers[i]);sheet.setColumnWidth(i,32*256);}book.write(out);return out.toByteArray();
        }catch(IOException e){throw new IllegalStateException("Template unavailable",e);}
    }
}
